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
): Promise<{ emailed: number }> {
  // Students never saw a class waiting for approval, so there is nothing to tell them.
  if (cls.approval === "pending" || cls.approval === "declined") return { emailed: 0 };
  const now = new Date();
  const oldStart = change.kind === "rescheduled" ? change.oldStartAt : cls.startAt;
  const oldTime = formatDateTime(oldStart.toISOString());
  const newTime = change.kind === "rescheduled" ? formatDateTime(cls.startAt.toISOString()) : undefined;
  const end = new Date(cls.startAt.getTime() + cls.durationMin * MIN);
  await Announcement.create({
    title: change.kind === "cancelled" ? `Class cancelled: ${cls.title} (${oldTime})` : `Class rescheduled: ${cls.title} is now ${newTime}`,
    body: change.reason,
    linkLabel: "See timetable",
    linkUrl: "/student/classes",
    audience: "batches",
    batches: cls.batches,
    pinned: false,
    publishAt: now,
    // Visible until the (new) class time is over, and for at least a day.
    expiresAt: new Date(Math.max(end.getTime(), now.getTime() + DAY)),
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
        link: absoluteUrl("/student/classes"),
      }),
    })),
  );
  return { emailed };
}
