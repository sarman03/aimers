import mongoose from "mongoose";
import { connectDB } from "@/lib/db/connect";
import { APPROVED_CLASS, Enrolment, LiveClass, Subject } from "@/lib/db/models";
import { enqueueEmails, withdrawEmails } from "@/lib/email/queue";
import { classReminderEmail } from "@/lib/email/templates";
import { formatTime } from "@/lib/format";
import { absoluteUrl } from "@/lib/seo";
import { classEnd } from "./status";

const MIN = 60_000;
/** Students are emailed this long before a class starts (the scheduler runs every 5 minutes). */
export const REMINDER_LEAD_MIN = 60;

export const classRef = (id: string) => `class:${id}`;

/**
 * Queues a reminder email to each student with active access for every class starting within the next hour that
 * hasn't been reminded for its current start time. A class is claimed before its emails are queued, so overlapping
 * scheduler runs never remind twice. The emails expire when the class ends. Returns how many were queued.
 */
export async function queueClassReminders(now = new Date()): Promise<number> {
  await connectDB();
  const due = await LiveClass.find({
    ...APPROVED_CLASS,
    status: { $in: ["scheduled", "rescheduled"] },
    startAt: { $gt: now, $lte: new Date(now.getTime() + REMINDER_LEAD_MIN * MIN) },
    $expr: { $ne: ["$reminderSentFor", "$startAt"] },
  }).lean();
  let queued = 0;
  for (const cls of due) {
    const claimed = await LiveClass.updateOne(
      { _id: cls._id, ...APPROVED_CLASS, startAt: cls.startAt, status: { $in: ["scheduled", "rescheduled"] }, reminderSentFor: { $ne: cls.startAt } },
      { $set: { reminderSentFor: cls.startAt } },
    );
    if (claimed.modifiedCount !== 1) continue;

    const studentIds = await Enrolment.distinct("student", { batch: { $in: cls.batches }, status: "active", validUntil: { $gt: now } });
    if (!studentIds.length) continue;
    const [users, subject] = await Promise.all([
      mongoose.connection.db!.collection("users")
        .find({ _id: { $in: studentIds }, status: { $ne: "suspended" } }, { projection: { name: 1, email: 1 } })
        .toArray(),
      Subject.findById(cls.subject, { name: 1 }).lean(),
    ]);
    const id = cls._id.toString();
    queued += await enqueueEmails(
      users.filter((u) => u.email).map((u) => ({
        kind: "class_reminder" as const,
        to: String(u.email),
        expiresAt: classEnd(cls),
        ref: classRef(id),
        ...classReminderEmail({
          studentName: String(u.name ?? "Student"),
          classTitle: cls.title,
          subjectName: subject?.name ?? "",
          time: formatTime(cls.startAt.toISOString()),
          durationMin: cls.durationMin,
          link: absoluteUrl("/student/classes"),
        }),
      })),
    );
  }
  return queued;
}

/** Stops unsent reminders for a class that was moved, cancelled or deleted. A moved class is reminded again later. */
export function withdrawClassReminders(id: string): Promise<number> {
  return withdrawEmails(classRef(id), "Withdrawn: the class was moved, cancelled or deleted");
}
