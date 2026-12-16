import mongoose, { type Types } from "mongoose";
import { Announcement, Enrolment } from "@/lib/db/models";
import { classChangedEmail } from "@/lib/email/templates";
import { sendEmail } from "@/lib/email/send";
import { formatDateTime } from "@/lib/format";
import { absoluteUrl } from "@/lib/seo";

const MIN = 60_000;
const DAY = 86_400_000;

type ChangedClass = { title: string; batches: Types.ObjectId[]; startAt: Date; durationMin: number };

/**
 * Tells the students of the class's batches that it moved or was cancelled: a dashboard announcement for those
 * batches, and an email to each student with an active enrolment. Emails are sent one by one and failures are logged,
 * never thrown. Step 10 moves bulk email to a queue with a daily cap.
 */
export async function notifyClassChange(
  cls: ChangedClass,
  change: { kind: "rescheduled"; oldStartAt: Date; reason: string } | { kind: "cancelled"; reason: string },
  actorId: string | null,
): Promise<{ emailed: number }> {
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
  let emailed = 0;
  for (const u of users) {
    if (!u.email) continue;
    try {
      await sendEmail({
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
      });
      emailed++;
    } catch (err) {
      console.error(`[classes] change email to user=${u._id} failed`, err);
    }
  }
  return { emailed };
}
