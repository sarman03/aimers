import { connectDB } from "@/lib/db/connect";
import { Batch, Course, Enrolment } from "@/lib/db/models";
import { countActiveInBatch } from "./enrolment";

export type CheckoutBatch = { id: string; name: string; startDate: string; full: boolean };
export type CheckoutView = {
  course: { id: string; title: string; slug: string; price: number; mrp: number | null; validityDays: number; isFree: boolean };
  batches: CheckoutBatch[];
  /** The student's active, in-date enrolment in one of this course's batches, if any. */
  activeEnrolmentId: string | null;
};

/** Live (uncached) data for the checkout page: capacity and the student's enrolments must be current. */
export async function getCheckoutView(slug: string, studentId: string): Promise<CheckoutView | null> {
  await connectDB();
  const c = await Course.findOne({ slug, isPublished: true }).lean();
  if (!c) return null;
  const [batches, active] = await Promise.all([
    Batch.find({ course: c._id, isOpenForEnrolment: true }).sort({ startDate: 1 }).lean(),
    Enrolment.findOne({ student: studentId, course: c._id, status: "active", validUntil: { $gt: new Date() } }, { _id: 1 }).lean(),
  ]);
  const withFull = await Promise.all(
    batches.map(async (b): Promise<CheckoutBatch> => ({
      id: b._id.toString(),
      name: b.name,
      startDate: b.startDate.toISOString(),
      full: !!b.capacity && (await countActiveInBatch(b._id)) >= b.capacity,
    })),
  );
  return {
    course: { id: c._id.toString(), title: c.title, slug: c.slug, price: c.price, mrp: c.mrp ?? null, validityDays: c.validityDays ?? 365, isFree: !!c.isFree || c.price === 0 },
    batches: withFull,
    activeEnrolmentId: active?._id.toString() ?? null,
  };
}
