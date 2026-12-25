import mongoose from "mongoose";
import { Batch, Course, Enrolment, JobRun } from "@/lib/db/models";
import { enqueueEmails } from "@/lib/email/queue";
import { expiryReminderEmail } from "@/lib/email/templates";
import { formatDate } from "@/lib/format";
import { absoluteUrl } from "@/lib/seo";
import { runInstalments } from "@/lib/payments/instalment-emails";
import { indiaDay } from "./day";

const DAY = 86_400_000;
const LOCK_MS = 2 * 60_000;
export const REMINDER_DAYS = 7;

/**
 * Runs `fn` once for (key, step): the step is recorded in the key's jobruns document when it finishes, and a short
 * lock stops two overlapping ticks from running the same day's jobs at once. Returns null if already done or locked.
 */
export async function onceFor<T>(key: string, step: string, now: Date, fn: () => Promise<T>): Promise<T | null> {
  await JobRun.updateOne({ key }, { $setOnInsert: { key, done: [], lockedUntil: null } }, { upsert: true }).catch((err) => {
    if ((err as { code?: number }).code !== 11000) throw err;
  });
  const claimed = await JobRun.findOneAndUpdate(
    { key, done: { $ne: step }, $or: [{ lockedUntil: null }, { lockedUntil: { $lte: now } }] },
    { $set: { lockedUntil: new Date(now.getTime() + LOCK_MS) } },
  );
  if (!claimed) return null;
  try {
    const out = await fn();
    await JobRun.updateOne({ key }, { $addToSet: { done: step }, $set: { lockedUntil: null } });
    return out;
  } catch (err) {
    await JobRun.updateOne({ key }, { $set: { lockedUntil: null } });
    throw err;
  }
}

/** Queues one reminder per enrolment ending within 7 days, once per validUntil (a renewal earns a new reminder). */
export async function sendExpiryReminders(now: Date): Promise<number> {
  const due = await Enrolment.find({
    status: "active",
    validUntil: { $gt: now, $lte: new Date(now.getTime() + REMINDER_DAYS * DAY) },
    $expr: { $ne: ["$expiryReminderFor", "$validUntil"] },
  }).lean();
  if (!due.length) return 0;
  const users = await mongoose.connection.db!.collection("users")
    .find({ _id: { $in: due.map((e) => e.student) }, status: { $ne: "suspended" } }, { projection: { name: 1, email: 1 } })
    .toArray();
  const userById = new Map(users.map((u) => [u._id.toString(), u]));
  const [courses, batches] = await Promise.all([
    Course.find({ _id: { $in: due.map((e) => e.course) } }, { title: 1 }).lean(),
    Batch.find({ _id: { $in: due.map((e) => e.batch) } }, { name: 1 }).lean(),
  ]);
  const courseTitle = new Map(courses.map((c) => [c._id.toString(), c.title]));
  const batchName = new Map(batches.map((b) => [b._id.toString(), b.name]));
  let queued = 0;
  for (const e of due) {
    const u = userById.get(e.student.toString());
    if (u?.email) {
      queued += await enqueueEmails([{
        kind: "expiry_reminder",
        to: String(u.email),
        ...expiryReminderEmail({
          studentName: String(u.name ?? "Student"),
          courseTitle: courseTitle.get(e.course.toString()) ?? "your course",
          batchName: batchName.get(e.batch.toString()) ?? "",
          validUntil: formatDate(e.validUntil.toISOString()),
          daysLeft: Math.max(1, Math.ceil((e.validUntil.getTime() - now.getTime()) / DAY)),
          endsWithExam: !!e.followsExam,
          link: absoluteUrl(`/student/courses/${e._id.toString()}`),
        }),
      }]);
    }
    await Enrolment.updateOne({ _id: e._id, validUntil: e.validUntil }, { $set: { expiryReminderFor: e.validUntil } });
  }
  return queued;
}

/** Active enrolments whose validity has passed become "expired". Access already ends at validUntil; this tidies status. */
export async function markExpiredEnrolments(now: Date): Promise<number> {
  const r = await Enrolment.updateMany({ status: "active", validUntil: { $lte: now } }, { $set: { status: "expired" } });
  return r.modifiedCount;
}

export type DailyResult = { day: string; reminders: number | null; expired: number | null; instalments: { paused: number; notices: number } | null };

/** The once-a-day jobs. Each runs at most once per India-time day, on the first tick that day. */
export async function runDailyJobs(now: Date): Promise<DailyResult> {
  const day = indiaDay(now);
  const key = `daily:${day}`;
  const reminders = await onceFor(key, "expiryReminders", now, () => sendExpiryReminders(now));
  const expired = await onceFor(key, "markExpired", now, () => markExpiredEnrolments(now));
  const instalments = await onceFor(key, "instalments", now, () => runInstalments(now));
  return { day, reminders, expired, instalments };
}
