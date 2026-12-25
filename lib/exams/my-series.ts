import type { Types } from "mongoose";
import { toSchedule, type SeriesSchedule } from "@/lib/admin/catalog/series-schedule";
import { connectDB } from "@/lib/db/connect";
import { Batch, Course, Enrolment } from "@/lib/db/models";

export type MySeries = {
  id: string; batchId: string; title: string; description: string;
  /** The course it came with, or null when the student took the series itself. */
  includedIn: string | null;
  validUntil: string; schedule: SeriesSchedule;
};

/** Every series the student can open now: taken on its own, or included in one of their courses (see lib/exams/access.ts). */
export async function listMySeries(studentId: string, now = new Date()): Promise<MySeries[]> {
  await connectDB();
  // Longest access first, so a series that comes from two places shows when it really ends.
  const active = await Enrolment.find({ student: studentId, status: "active", validUntil: { $gt: now } }, { course: 1, validUntil: 1 }).sort({ validUntil: -1 }).lean();
  if (active.length === 0) return [];
  const mine = active.map((e) => e.course);
  const series = await Course.find({ kind: "test_series", $or: [{ _id: { $in: mine } }, { includedIn: { $in: mine } }] }).sort({ order: 1, title: 1 }).lean();
  const [batches, courses] = await Promise.all([
    Batch.find({ course: { $in: series.map((s) => s._id) } }, { course: 1 }).lean(),
    Course.find({ _id: { $in: mine } }, { title: 1 }).lean(),
  ]);
  const title = new Map(courses.map((c) => [c._id.toString(), c.title]));
  return series.flatMap((s): MySeries[] => {
    const batch = batches.find((b) => b.course.equals(s._id));
    const gives = (course: Types.ObjectId) => course.equals(s._id) || (s.includedIn ?? []).some((c) => c.equals(course));
    const source = active.find((e) => gives(e.course));
    if (!batch || !source) return [];
    return [{
      id: s._id.toString(), batchId: batch._id.toString(), title: s.title, description: s.description ?? "",
      includedIn: source.course.equals(s._id) ? null : title.get(source.course.toString()) ?? null,
      validUntil: source.validUntil.toISOString(), schedule: toSchedule(s.schedule),
    }];
  });
}
