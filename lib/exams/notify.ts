import mongoose, { type Types } from "mongoose";
import { Enrolment } from "@/lib/db/models";
import { enqueueEmails } from "@/lib/email/queue";
import { testPublishedEmail } from "@/lib/email/templates";
import { formatDateTime } from "@/lib/format";
import { absoluteUrl } from "@/lib/seo";

type PublishedTest = {
  _id: Types.ObjectId | string; title: string; batches: Types.ObjectId[]; isFree: boolean; durationMin: number;
  windowStart?: Date | null; windowEnd?: Date | null;
};

/**
 * Queues a "new test" email to each student with an active enrolment in the test's batches. Free tests are open to
 * everyone and send nothing (they would reach every registered student).
 */
export async function notifyTestPublished(test: PublishedTest, now = new Date()): Promise<number> {
  if (test.isFree || !test.batches.length) return 0;
  const studentIds = await Enrolment.distinct("student", { batch: { $in: test.batches }, status: "active", validUntil: { $gt: now } });
  if (!studentIds.length) return 0;
  const users = await mongoose.connection.db!.collection("users")
    .find({ _id: { $in: studentIds }, status: { $ne: "suspended" } }, { projection: { name: 1, email: 1 } })
    .toArray();
  const opens = test.windowStart && test.windowStart > now ? formatDateTime(test.windowStart.toISOString()) : undefined;
  const closes = test.windowEnd ? formatDateTime(test.windowEnd.toISOString()) : undefined;
  return enqueueEmails(
    users.filter((u) => u.email).map((u) => ({
      kind: "test_published" as const,
      to: String(u.email),
      ...testPublishedEmail({
        studentName: String(u.name ?? "Student"), testTitle: test.title, opens, closes, durationMin: test.durationMin,
        link: absoluteUrl(`/student/tests/${test._id.toString()}`),
      }),
    })),
  );
}
