import { z } from "zod";
import { writeAudit } from "@/lib/audit/write-audit";
import { dropPlanBatches } from "@/lib/plan/plan";
import { connectDB } from "@/lib/db/connect";
import { Batch, Course, Enrolment, Payment } from "@/lib/db/models";
import type { Actor } from "../actor";
import { istDate, toDateInput } from "../dates";
import { AdminRuleError, NotFoundError } from "../errors";
import { NOT_SERIES } from "./series-batches";
import { checkbox, optionalInt, requiredText } from "../form-data";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date");

export const batchSchema = z
  .object({
    name: requiredText("Batch name", 120),
    startDate: day,
    endDate: z.preprocess((v) => (typeof v === "string" ? v : ""), z.union([z.literal(""), day])),
    isOpenForEnrolment: checkbox,
    capacity: optionalInt("Capacity", 1, 100000),
  })
  .refine((v) => !v.endDate || v.endDate >= v.startDate, { path: ["endDate"], message: "End date must be on or after the start date" });
export type BatchInput = z.infer<typeof batchSchema>;

export type BatchRow = { id: string; name: string; startDate: string; endDate: string; isOpenForEnrolment: boolean; capacity: number | null };

const audit = (actor: Actor, action: string, id: string, meta: Record<string, unknown> = {}) =>
  writeAudit({ actorId: actor.id, actorRole: actor.role, action: `batch.${action}`, targetType: "batch", targetId: id, meta });

const toDoc = (input: BatchInput) => ({
  name: input.name,
  startDate: istDate(input.startDate),
  endDate: input.endDate ? istDate(input.endDate) : null,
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
    isOpenForEnrolment: b.isOpenForEnrolment ?? true,
    capacity: b.capacity ?? null,
  }));
}

export async function createBatch(courseId: string, input: BatchInput, actor: Actor): Promise<string> {
  await connectDB();
  if (!(await Course.exists({ _id: courseId, ...NOT_SERIES }))) throw new NotFoundError("This course");
  const doc = await Batch.create({ course: courseId, ...toDoc(input) });
  await audit(actor, "created", doc._id.toString(), { course: courseId, name: input.name });
  return doc._id.toString();
}

export async function updateBatch(id: string, input: BatchInput, actor: Actor): Promise<void> {
  await connectDB();
  const res = await Batch.updateOne({ _id: id }, { $set: toDoc(input) });
  if (res.matchedCount === 0) throw new NotFoundError("This batch");
  await audit(actor, "updated", id, { name: input.name, isOpenForEnrolment: input.isOpenForEnrolment });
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
  await dropPlanBatches([doc._id]);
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
