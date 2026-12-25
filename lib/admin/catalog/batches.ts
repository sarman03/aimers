import { z } from "zod";
import { todayInIndia } from "@/lib/auth/age";
import { writeAudit } from "@/lib/audit/write-audit";
import { connectDB } from "@/lib/db/connect";
import { Batch, Course, Enrolment, Payment } from "@/lib/db/models";
import type { Actor } from "../actor";
import { endOfIstDay, istDate, toDateInput } from "../dates";
import { AdminRuleError, FieldError, NotFoundError } from "../errors";
import { NOT_SERIES } from "./series-batches";
import { checkbox, optionalInt, requiredText } from "../form-data";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date");

export const batchSchema = z
  .object({
    name: requiredText("Batch name", 120),
    startDate: day,
    endDate: z.preprocess((v) => (typeof v === "string" ? v : ""), z.union([z.literal(""), day])),
    examDate: z.string({ error: "Enter the exam date" }).regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the exam date"),
    isOpenForEnrolment: checkbox,
    capacity: optionalInt("Capacity", 1, 100000),
  })
  .refine((v) => !v.endDate || v.endDate >= v.startDate, { path: ["endDate"], message: "End date must be on or after the start date" })
  .refine((v) => v.examDate >= v.startDate, { path: ["examDate"], message: "The exam must be on or after the start date" });
export type BatchInput = z.infer<typeof batchSchema>;

export type BatchRow = { id: string; name: string; startDate: string; endDate: string; examDate: string; isOpenForEnrolment: boolean; capacity: number | null };

const audit = (actor: Actor, action: string, id: string, meta: Record<string, unknown> = {}) =>
  writeAudit({ actorId: actor.id, actorRole: actor.role, action: `batch.${action}`, targetType: "batch", targetId: id, meta });

const toDoc = (input: BatchInput) => ({
  name: input.name,
  startDate: istDate(input.startDate),
  endDate: input.endDate ? istDate(input.endDate) : null,
  examDate: endOfIstDay(input.examDate),
  isOpenForEnrolment: input.isOpenForEnrolment,
  capacity: input.capacity,
});

export async function listBatchesAdmin(courseId: string): Promise<BatchRow[]> {
  await connectDB();
  const rows = await Batch.find({ course: courseId }).sort({ startDate: 1, name: 1 }).lean();
  return rows.map((b) => ({
    id: b._id.toString(),
    name: b.name,
    startDate: toDateInput(b.startDate),
    endDate: toDateInput(b.endDate),
    examDate: toDateInput(b.examDate),
    isOpenForEnrolment: b.isOpenForEnrolment ?? true,
    capacity: b.capacity ?? null,
  }));
}

/** A mistyped past date would end access for the whole batch at once. */
function assertNotPast(examDate: string) {
  if (examDate < todayInIndia()) throw new FieldError("examDate", "Choose today or a later date");
}

export async function createBatch(courseId: string, input: BatchInput, actor: Actor): Promise<string> {
  await connectDB();
  if (!(await Course.exists({ _id: courseId, ...NOT_SERIES }))) throw new NotFoundError("This course");
  assertNotPast(input.examDate);
  const doc = await Batch.create({ course: courseId, ...toDoc(input) });
  await audit(actor, "created", doc._id.toString(), { course: courseId, name: input.name });
  return doc._id.toString();
}

/** Saves the batch. A new exam date also moves access for every student whose access ends with the exam; returns how many. */
export async function updateBatch(id: string, input: BatchInput, actor: Actor): Promise<{ moved: number }> {
  await connectDB();
  const before = await Batch.findById(id, { examDate: 1 }).lean();
  if (!before) throw new NotFoundError("This batch");
  const from = toDateInput(before.examDate);
  if (input.examDate !== from) assertNotPast(input.examDate);
  const doc = toDoc(input);
  const res = await Batch.updateOne({ _id: id }, { $set: doc });
  if (res.matchedCount === 0) throw new NotFoundError("This batch");
  // Runs on every save, not only when the date differs, so saving again repairs a save that stopped halfway.
  const follows = { batch: id, followsExam: true, status: { $ne: "refunded" as const } };
  const { modifiedCount: moved } = await Enrolment.updateMany({ ...follows, validUntil: { $ne: doc.examDate } }, { $set: { validUntil: doc.examDate } });
  // Access that ended on the old date comes back when the exam is postponed.
  if (doc.examDate > new Date()) await Enrolment.updateMany({ ...follows, status: "expired" }, { $set: { status: "active" } });
  await audit(actor, "updated", id, { name: input.name, isOpenForEnrolment: input.isOpenForEnrolment, ...(from !== input.examDate && { examDate: { from, to: input.examDate }, moved }) });
  return { moved };
}

const CLOSE_INSTEAD = 'Untick "Open for enrolment" to close it instead.';

/**
 * Refused while any student is (or was) enrolled in the batch, or a payment names it:
 * their courses, receipts and results would lose their batch.
 */
export async function deleteBatch(id: string, actor: Actor): Promise<void> {
  await connectDB();
  if (!(await Batch.exists({ _id: id }))) throw new NotFoundError("This batch");
  const [students, payments] = await Promise.all([
    Enrolment.countDocuments({ batch: id }),
    Payment.countDocuments({ $or: [{ batch: id }, { "alsoUnlocks.batch": id }] }),
  ]);
  if (students > 0) {
    throw new AdminRuleError(
      `${students} student${students === 1 ? " is" : "s are"} enrolled in this batch (including past enrolments), so it can't be deleted. ${CLOSE_INSTEAD}`,
    );
  }
  if (payments > 0) {
    throw new AdminRuleError(`${payments} payment${payments === 1 ? " names" : "s name"} this batch on its receipt, so it can't be deleted. ${CLOSE_INSTEAD}`);
  }
  const doc = await Batch.findByIdAndDelete(id).lean();
  if (!doc) throw new NotFoundError("This batch");
  await audit(actor, "deleted", id, { course: doc.course.toString(), name: doc.name });
}

/** Every batch with its course, for pickers such as announcement audiences. */
export async function batchOptions(): Promise<{ value: string; label: string }[]> {
  await connectDB();
  const [batches, courses] = await Promise.all([Batch.find().sort({ startDate: -1 }).lean(), Course.find({}, { title: 1, kind: 1 }).lean()]);
  const byId = new Map(courses.map((c) => [c._id.toString(), c]));
  return batches.map((b) => {
    const c = byId.get(b.course.toString());
    return { value: b._id.toString(), label: c?.kind === "test_series" ? c.title : `${c?.title ?? "Course"}: ${b.name}` };
  });
}
