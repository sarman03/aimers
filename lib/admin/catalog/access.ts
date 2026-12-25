import type { Types } from "mongoose";
import { LIFETIME } from "@/lib/access-end";
import { connectDB } from "@/lib/db/connect";
import { Batch, Course } from "@/lib/db/models";
import { formatDate } from "@/lib/format";
import { FieldError } from "../errors";

export type AccessOption = { batchId: string; courseId: string; course: string; batch: string; note: string; /** Ticked by its group's "All" button. */ inAll: boolean; isSeries: boolean };

/** Everything an admin can give access to: course batches and test series. "All" picks each published one's earliest open batch. */
export async function accessOptions(): Promise<AccessOption[]> {
  await connectDB();
  const [courses, batches] = await Promise.all([
    Course.find({}, { title: 1, isPublished: 1, kind: 1, includedIn: 1 }).sort({ order: 1, title: 1 }).lean(),
    Batch.find().sort({ startDate: 1, name: 1 }).lean(),
  ]);
  const title = new Map(courses.map((c) => [c._id.toString(), c.title]));
  return courses.flatMap((c) => {
    const isSeries = c.kind === "test_series";
    const includedIn = (c.includedIn ?? []).map((id) => title.get(id.toString())).filter(Boolean);
    const own = batches.filter((b) => b.course.equals(c._id));
    const main = c.isPublished === false ? undefined : own.find((b) => b.isOpenForEnrolment !== false);
    return own.map((b) => ({
      batchId: b._id.toString(), courseId: c._id.toString(), course: c.title, batch: b.name, inAll: b === main, isSeries,
      note: [!isSeries && (b.examDate ? `until the exam, ${formatDate(b.examDate.toISOString())}` : "no exam date yet"), isSeries && includedIn.length > 0 && `already included in ${includedIn.join(" and ")}`, c.isPublished === false && (isSeries ? "hidden" : "hidden course"), b.isOpenForEnrolment === false && "closed batch"].filter(Boolean).join(", "),
    }));
  });
}

/** The chosen batches in the order given. Refuses removed batches and two batches of one course. */
export async function resolveBatches(batchIds: string[]) {
  await connectDB();
  const ids = [...new Set(batchIds)];
  const found = new Map((await Batch.find({ _id: { $in: ids } }, { course: 1, name: 1, examDate: 1 }).lean()).map((b) => [b._id.toString(), b]));
  const batches = ids.map((id) => found.get(id)).filter((b) => b !== undefined);
  if (batches.length !== ids.length || ids.length === 0) throw new FieldError("batchIds", "One of these batches no longer exists. Reload the page and choose again");
  if (new Set(batches.map((b) => b.course.toString())).size !== batches.length) throw new FieldError("batchIds", "Choose only one batch for each course");
  return batches;
}

export type AccessEnd = { validUntil: Date; followsExam: boolean };

/**
 * When access ends if no date is chosen: with the exam for a course batch, never for a test series.
 * Refuses a course batch whose exam date is missing or over, naming it so the admin knows what to fix.
 */
export async function defaultAccess(
  batches: { _id: Types.ObjectId; course: Types.ObjectId; name: string; examDate?: Date | null }[],
  field: string,
): Promise<Map<string, AccessEnd>> {
  const courses = new Map((await Course.find({ _id: { $in: batches.map((b) => b.course) } }, { title: 1, kind: 1 }).lean()).map((c) => [c._id.toString(), c]));
  return new Map(batches.map((b): [string, AccessEnd] => {
    const c = courses.get(b.course.toString());
    if (c?.kind === "test_series") return [b._id.toString(), { validUntil: LIFETIME, followsExam: false }];
    const what = `${c?.title ?? "This course"} (${b.name})`;
    if (!b.examDate) throw new FieldError(field, `${what} has no exam date yet. Add it to the batch under Courses first`);
    if (b.examDate <= new Date()) throw new FieldError(field, `The exam for ${what} is over. Choose a newer batch, or change its exam date under Courses`);
    return [b._id.toString(), { validUntil: b.examDate, followsExam: true }];
  }));
}
