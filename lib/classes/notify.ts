import mongoose, { type Types } from "mongoose";
import { Announcement, Enrolment } from "@/lib/db/models";
import { classChangedEmail } from "@/lib/email/templates";
import { enqueueEmails } from "@/lib/email/queue";
import { formatDateTime } from "@/lib/format";
import { absoluteUrl } from "@/lib/seo";

const MIN = 60_000;
const DAY = 86_400_000;

type ChangedClass = { title: string; batches: Types.ObjectId[]; startAt: Date; durationMin: number; approval?: string | null };

/**
 * Tells the students of the class's batches that it moved or was cancelled: a dashboard announcement for those
 * batches, and an email to each student with an active enrolment. The emails go through the queue (lib/email/queue.ts),
 * so they leave on the next scheduler tick within the daily cap. Returns how many were queued.
 */
export async function notifyClassChange(
  cls: ChangedClass,
  change: { kind: "rescheduled"; oldStartAt: Date; reason: string } | { kind: "cancelled"; reason: string },
  actorId: string | null,
  /** When several classes of a repeat changed at once: their schedule in words, before and after. Still one notice and one email. */
  series?: { oldTime: string; newTime?: string },
): Promise<{ emailed: number }> {
  // Students never saw a class waiting for approval, so there is nothing to tell them.
  if (cls.approval === "pending" || cls.approval === "declined") return { emailed: 0 };
  const now = new Date();
  const oldStart = change.kind === "rescheduled" ? change.oldStartAt : cls.startAt;
  const oldTime = series?.oldTime ?? formatDateTime(oldStart.toISOString());
  const newTime = change.kind === "rescheduled" ? (series?.newTime ?? formatDateTime(cls.startAt.toISOString())) : undefined;
  const noun = series ? "Classes" : "Class";
  const end = new Date(cls.startAt.getTime() + cls.durationMin * MIN);
  await Announcement.create({
    title: change.kind === "cancelled" ? `${noun} cancelled: ${cls.title} (${oldTime})` : `${noun} rescheduled: ${cls.title}${series ? "." : " is"} ${series ? "Now" : "now"} ${series ? newTime!.replace(/^Every/, "every") : newTime}`,
    body: change.reason,
    linkLabel: "See timetable",
    linkUrl: "/student/classes",
    audience: "batches",
    batches: cls.batches,
    pinned: false,
    publishAt: now,
    // Visible until the (new) class time is over, and for at least a day (a week when several classes changed).
    expiresAt: new Date(Math.max(end.getTime(), now.getTime() + (series ? 7 : 1) * DAY)),
    createdBy: actorId ? new mongoose.Types.ObjectId(actorId) : null,
  });

  const studentIds = await Enrolment.distinct("student", { batch: { $in: cls.batches }, status: "active", validUntil: { $gt: now } });
  const users = await mongoose.connection.db!.collection("users")
    .find({ _id: { $in: studentIds }, status: { $ne: "suspended" } }, { projection: { name: 1, email: 1 } })
    .toArray();
  const emailed = await enqueueEmails(
    users.filter((u) => u.email).map((u) => ({
      kind: "class_change" as const,
      to: String(u.email),
      ...classChangedEmail({
        studentName: String(u.name ?? "Student"),
        classTitle: cls.title,
        kind: change.kind,
        oldTime,
        newTime,
        reason: change.reason,
        several: Boolean(series),
        link: absoluteUrl("/student/classes"),
      }),
    })),
  );
  return { emailed };
}
