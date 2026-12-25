import type { Types } from "mongoose";
import { activeBatchIds } from "@/lib/classes/student";
import { connectDB } from "@/lib/db/connect";
import { Batch, Course, Enrolment } from "@/lib/db/models";

/*
 * Who gets a test. The only place that knows a course can include test series: classes, lectures and study materials
 * use activeBatchIds and never see a series through a course. Worked out each time, so a series ends with its course.
 */

/** Batches whose tests this student may take: their own, and every series included in a course they can open now. */
export async function testBatchIds(studentId: string, now = new Date()): Promise<Types.ObjectId[]> {
  await connectDB();
  const [own, courses] = await Promise.all([
    activeBatchIds(studentId, now),
    Enrolment.distinct("course", { student: studentId, status: "active", validUntil: { $gt: now } }),
  ]);
  if (courses.length === 0) return own;
  const series = await Course.find({ kind: "test_series", includedIn: { $in: courses } }, { _id: 1 }).lean();
  if (series.length === 0) return own;
  const included = (await Batch.find({ course: { $in: series.map((c) => c._id) } }, { _id: 1 }).lean()).map((b) => b._id);
  const seen = new Set(own.map(String));
  return [...own, ...included.filter((b) => !seen.has(b.toString()))];
}

/** Matches the enrolments that give these batches' tests: in the batch, or in a course that includes the series. */
export async function enrolmentsForTestBatches(batchIds: Types.ObjectId[]): Promise<{ $or: Record<string, unknown>[] }> {
  await connectDB();
  const owners = await Batch.distinct("course", { _id: { $in: batchIds } });
  const courses = await Course.distinct("includedIn", { _id: { $in: owners }, kind: "test_series" });
  return { $or: [{ batch: { $in: batchIds } }, ...(courses.length ? [{ course: { $in: courses } }] : [])] };
}

export async function studentIdsForTestBatches(batchIds: Types.ObjectId[], now = new Date()): Promise<Types.ObjectId[]> {
  return Enrolment.distinct("student", { ...(await enrolmentsForTestBatches(batchIds)), status: "active", validUntil: { $gt: now } });
}
