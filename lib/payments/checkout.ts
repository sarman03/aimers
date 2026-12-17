import mongoose from "mongoose";
import { needsGuardianConsent, todayInIndia } from "@/lib/auth/age";
import type { SessionUser } from "@/lib/auth/session";
import { connectDB } from "@/lib/db/connect";
import { Batch, Course, Enrolment, Payment } from "@/lib/db/models";
import { checkRateLimit } from "@/lib/rate-limit";
import { countActiveInBatch, activateEnrolment } from "./enrolment";
import { getGateway } from "./gateway";

/** A reason the student cannot buy right now; the message is shown to them as-is. */
export class CheckoutError extends Error {}

export const CONSENT_MESSAGE = "Your parent or guardian needs to confirm your account before you can buy a course.";

type Buyer = Pick<SessionUser, "id" | "role" | "dateOfBirth" | "guardianConsentAt">;
const isId = (v: string) => mongoose.isValidObjectId(v) && /^[a-f0-9]{24}$/i.test(v);

export async function startCheckout(
  user: Buyer,
  input: { courseId: string; batchId: string },
): Promise<{ paymentId: string; orderId: string; amount: number; free: boolean; enrolmentId?: string }> {
  if (user.role !== "student") throw new CheckoutError("Only student accounts can buy courses.");
  if (needsGuardianConsent(user, todayInIndia())) throw new CheckoutError(CONSENT_MESSAGE);
  if (!isId(input.courseId) || !isId(input.batchId)) throw new CheckoutError("Please choose a batch.");
  if (!(await checkRateLimit(`order:${user.id}`, 20, 3600))) throw new CheckoutError("Too many checkout attempts in the last hour. Please try again later.");
  await connectDB();
  const course = await Course.findOne({ _id: input.courseId, isPublished: true }).lean();
  if (!course) throw new CheckoutError("This course is not available.");
  const batch = await Batch.findOne({ _id: input.batchId, course: course._id, isOpenForEnrolment: true }).lean();
  if (!batch) throw new CheckoutError("This batch is not open for enrolment.");
  if (batch.capacity && (await countActiveInBatch(batch._id)) >= batch.capacity) throw new CheckoutError("This batch is full.");
  const already = await Enrolment.exists({ student: user.id, batch: batch._id, status: "active", validUntil: { $gt: new Date() } });
  if (already) throw new CheckoutError("You are already enrolled in this batch.");

  const free = course.isFree || course.price === 0;
  const amount = free ? 0 : Math.round(course.price * 100);
  const base = { student: user.id, course: course._id, batch: batch._id, amount };
  if (free) {
    const p = await Payment.create({ ...base, method: "free", gateway: "none" });
    const { enrolmentId } = await activateEnrolment(p._id.toString());
    return { paymentId: p._id.toString(), orderId: "", amount: 0, free: true, enrolmentId };
  }
  const gateway = getGateway();
  const p = await Payment.create({ ...base, method: "online", gateway: gateway.name });
  const order = await gateway.createOrder({ amount, receipt: p._id.toString() });
  await Payment.updateOne({ _id: p._id }, { $set: { gatewayOrderId: order.orderId } });
  console.info(`[payments] order created payment=${p._id} order=${order.orderId} amount=${amount}`);
  return { paymentId: p._id.toString(), orderId: order.orderId, amount, free: false };
}

export async function completeCheckout(
  user: Pick<SessionUser, "id">,
  input: { orderId: string; gatewayPaymentId: string; signature: string },
): Promise<{ enrolmentId: string }> {
  await connectDB();
  const payment = await Payment.findOne({ gatewayOrderId: input.orderId, student: user.id }).lean();
  if (!payment) throw new CheckoutError("We couldn't find this payment. Please contact us if money was deducted.");
  const ok = await getGateway().verifyPayment(input);
  if (!ok) {
    await Payment.updateOne({ _id: payment._id, status: "created" }, { $set: { status: "failed" } });
    console.warn(`[payments] verification failed payment=${payment._id} order=${input.orderId}`);
    throw new CheckoutError("Payment could not be verified. If money was deducted, it will be activated once confirmed.");
  }
  await Payment.updateOne({ _id: payment._id, gatewayPaymentId: { $exists: false } }, { $set: { gatewayPaymentId: input.gatewayPaymentId } });
  const { enrolmentId } = await activateEnrolment(payment._id.toString());
  console.info(`[payments] verified payment=${payment._id} order=${input.orderId} enrolment=${enrolmentId}`);
  return { enrolmentId };
}
