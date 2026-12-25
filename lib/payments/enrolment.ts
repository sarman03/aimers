import mongoose, { type Types } from "mongoose";
import { connectDB } from "@/lib/db/connect";
import { Batch, Course, Enrolment, Payment, type PaymentDoc } from "@/lib/db/models";
import { paymentConfirmationEmail } from "@/lib/email/templates";
import { hasPassword } from "@/lib/auth/passwords";
import { sendEmail } from "@/lib/email/send";
import { accessEnd, isLifetime } from "@/lib/access-end";
import { formatINR } from "@/lib/format";
import { absoluteUrl } from "@/lib/seo";
import { planDetails } from "./instalment-emails";
import { listPlans } from "./instalments";
import { nextReceiptNo } from "./receipt-number";

const DAY = 86_400_000;
type LeanPayment = PaymentDoc & { _id: Types.ObjectId };

export class PaymentStateError extends Error {}

const SOURCE_FOR_METHOD = { online: "online", free: "free" } as const;
const sourceFor = (method: string) => SOURCE_FOR_METHOD[method as keyof typeof SOURCE_FOR_METHOD] ?? "offline";

/**
 * Marks a payment paid and activates (or extends) the student's enrolment. Safe to call any number of times,
 * including concurrently (checkout verify + webhook): only the call that flips the payment to "paid" takes a receipt
 * number and sends the email; the enrolment carries the payment id so it is never extended twice for one payment.
 */
export async function activateEnrolment(paymentId: string): Promise<{ enrolmentId: string; receiptNo: string; firstActivation: boolean }> {
  await connectDB();
  const now = new Date();
  let payment = await Payment.findOneAndUpdate(
    { _id: paymentId, status: { $in: ["created", "failed"] } },
    { $set: { status: "paid" } },
    { returnDocument: "after" },
  ).lean<LeanPayment>();
  const firstActivation = !!payment;
  if (payment && !payment.paidAt) {
    await Payment.updateOne({ _id: payment._id, paidAt: null }, { $set: { paidAt: now } });
    payment.paidAt = now;
  }
  if (!payment) {
    payment = await Payment.findById(paymentId).lean<LeanPayment>();
    if (!payment) throw new PaymentStateError("Payment not found.");
    if (payment.status !== "paid") throw new PaymentStateError(`Payment is ${payment.status}.`);
  }
  if (firstActivation && !payment.receiptNo) {
    const receiptNo = await nextReceiptNo(now);
    await Payment.updateOne({ _id: payment._id, receiptNo: { $exists: false } }, { $set: { receiptNo } });
    payment = (await Payment.findById(payment._id).lean<LeanPayment>())!;
  }

  const unlocks = [{ course: payment.course, batch: payment.batch }, ...(payment.alsoUnlocks ?? []).map((x) => ({ course: x.course, batch: x.batch }))];
  const courses = new Map((await Course.find({ _id: { $in: unlocks.map((x) => x.course) } }, { validityDays: 1, title: 1 }).lean()).map((c) => [c._id.toString(), c]));
  if (!courses.has(payment.course.toString())) throw new PaymentStateError("Course not found.");
  const exams = new Map((await Batch.find({ _id: { $in: unlocks.map((x) => x.batch) } }, { examDate: 1 }).lean()).map((b) => [b._id.toString(), b.examDate]));
  const enrolmentIds: string[] = [];
  for (const x of unlocks) {
    const course = courses.get(x.course.toString());
    if (course) enrolmentIds.push(await upsertEnrolment({ ...payment, ...x }, course.validityDays ?? 365, exams.get(x.batch.toString()) ?? null, now));
  }
  const enrolmentId = enrolmentIds[0];

  if (firstActivation) await sendConfirmation(payment, unlocks, enrolmentId).catch((err) => console.error("[payments] confirmation email failed", err));
  return { enrolmentId, receiptNo: payment.receiptNo ?? "", firstActivation };
}

/** A batch with an exam date gives access until the exam, however many payments are made. Otherwise each payment adds validityDays. */
async function upsertEnrolment(payment: LeanPayment, validityDays: number, examDate: Date | null, now: Date): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const existing = await Enrolment.findOne({ student: payment.student, batch: payment.batch }).lean();
    if (existing?.payment?.equals(payment._id)) return existing._id.toString();
    const source = sourceFor(payment.method);
    if (!existing) {
      try {
        const created = await Enrolment.create({
          student: payment.student, course: payment.course, batch: payment.batch, status: "active",
          validFrom: now, validUntil: examDate ?? new Date(now.getTime() + validityDays * DAY), followsExam: !!examDate, source, payment: payment._id, plan: payment.plan ?? null,
        });
        return created._id.toString();
      } catch (err) {
        if ((err as { code?: number }).code === 11000) continue;
        throw err;
      }
    }
    const inDate = existing.status === "active" && existing.validUntil > now;
    // A payment never takes lifetime access, or a later end date chosen by an admin, away.
    const longer = existing.status !== "refunded" && (isLifetime(existing.validUntil) || (!!examDate && existing.validUntil > examDate));
    const base = inDate ? existing.validUntil : now;
    const end = longer
      ? { validUntil: existing.validUntil, followsExam: existing.followsExam ?? false }
      : { validUntil: examDate ?? new Date(base.getTime() + validityDays * DAY), followsExam: !!examDate };
    const res = await Enrolment.updateOne(
      { _id: existing._id, payment: existing.payment },
      { $set: { status: "active", validFrom: inDate ? existing.validFrom : now, ...end, payment: payment._id, plan: payment.plan ?? null, source, course: payment.course } },
    );
    if (res.modifiedCount === 1) return existing._id.toString();
  }
  throw new PaymentStateError("Could not activate the enrolment. Please try again.");
}

async function sendConfirmation(payment: LeanPayment, unlocks: { course: Types.ObjectId; batch: Types.ObjectId }[], enrolmentId: string) {
  const [user, courses, batches, enrolment] = await Promise.all([
    mongoose.connection.db!.collection("users").findOne({ _id: payment.student }, { projection: { name: 1, email: 1 } }),
    Course.find({ _id: { $in: unlocks.map((x) => x.course) } }, { title: 1 }).lean(),
    Batch.find({ _id: { $in: unlocks.map((x) => x.batch) } }, { name: 1 }).lean(),
    Enrolment.findById(enrolmentId, { validUntil: 1 }).lean(),
  ]);
  if (!user?.email) return;
  const [plan] = payment.plan ? await listPlans({ _id: payment.plan.toString() }) : [];
  const title = new Map(courses.map((c) => [c._id.toString(), c.title]));
  const batchName = new Map(batches.map((b) => [b._id.toString(), b.name]));
  const names = (list: (string | undefined)[]) => [...new Set(list.filter(Boolean))].join(" + ");
  await sendEmail({
    to: String(user.email),
    ...paymentConfirmationEmail({
      studentName: String(user.name ?? "Student"),
      courseTitle: names(unlocks.map((x) => title.get(x.course.toString()))),
      batchName: names(unlocks.map((x) => batchName.get(x.batch.toString()))),
      amount: formatINR(payment.amount / 100),
      receiptNo: payment.receiptNo ?? "",
      validUntil: enrolment ? accessEnd(enrolment.validUntil) : "",
      plan: plan ? planDetails(plan) : undefined,
      link: absoluteUrl(`/student/courses/${enrolmentId}`),
      needsPassword: !(await hasPassword(payment.student.toString())),
    }),
  });
}

/** The access rule used by classes, materials and tests: active and in date. */
export async function hasActiveEnrolment(studentId: string, batchId: string): Promise<boolean> {
  await connectDB();
  return !!(await Enrolment.exists({ student: studentId, batch: batchId, status: "active", validUntil: { $gt: new Date() } }));
}

export async function countActiveInBatch(batchId: Types.ObjectId | string): Promise<number> {
  return Enrolment.countDocuments({ batch: batchId, status: "active", validUntil: { $gt: new Date() } });
}
