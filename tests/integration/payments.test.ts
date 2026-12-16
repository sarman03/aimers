import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { Batch, Course, DevEmail, Enrolment, ExamCategory, Payment } from "@/lib/db/models";
import { CONSENT_MESSAGE, completeCheckout, startCheckout } from "@/lib/payments/checkout";
import { activateEnrolment, hasActiveEnrolment } from "@/lib/payments/enrolment";
import { getGateway } from "@/lib/payments/gateway";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const DAY = 86_400_000;

async function fixture(opts: { price?: number; isFree?: boolean; capacity?: number | null; open?: boolean } = {}) {
  const cat = await ExamCategory.create({ name: "PAU CET", shortName: "PAU CET", slug: "pau-cet" });
  const course = await Course.create({
    title: "PAU CET Crash", slug: "pau-cet-crash", examCategory: cat._id, price: opts.price ?? 4999, validityDays: 180, isFree: opts.isFree ?? false,
  });
  const batch = await Batch.create({
    course: course._id, name: "Morning", startDate: new Date(), capacity: opts.capacity ?? null, isOpenForEnrolment: opts.open ?? true,
  });
  const { insertedId } = await mongoose.connection.db!.collection("users").insertOne({ name: "Asha", email: "asha@x.com", role: "student" });
  const user = { id: insertedId.toString(), role: "student" as const, dateOfBirth: "2000-01-01", guardianConsentAt: null };
  return { course, batch, user, input: { courseId: course._id.toString(), batchId: batch._id.toString() } };
}

async function buy(user: Parameters<typeof startCheckout>[0], input: { courseId: string; batchId: string }) {
  const order = await startCheckout(user, input);
  const result = await getGateway().simulatePayment!({ orderId: order.orderId, amount: order.amount });
  return completeCheckout(user, result);
}

describe("checkout", () => {
  it("refuses a minor without guardian consent", async () => {
    const { user, input } = await fixture();
    await expect(startCheckout({ ...user, dateOfBirth: "2015-01-01" }, input)).rejects.toThrow(CONSENT_MESSAGE);
    await expect(startCheckout({ ...user, dateOfBirth: "2015-01-01", guardianConsentAt: new Date() }, input)).resolves.toBeTruthy();
  });

  it("refuses closed and full batches", async () => {
    const closed = await fixture({ open: false });
    await expect(startCheckout(closed.user, closed.input)).rejects.toThrow("This batch is not open for enrolment.");
    await clearTestDB();
    const full = await fixture({ capacity: 1 });
    await Enrolment.create({ student: new mongoose.Types.ObjectId(), course: full.course._id, batch: full.batch._id, validFrom: new Date(), validUntil: new Date(Date.now() + DAY), source: "offline" });
    await expect(startCheckout(full.user, full.input)).rejects.toThrow("This batch is full.");
  });

  it("charges the server price, activates the enrolment, numbers the receipt and emails the student", async () => {
    const { user, input } = await fixture();
    const { enrolmentId } = await buy(user, input);
    const payment = await Payment.findOne().lean();
    expect(payment).toMatchObject({ amount: 499_900, status: "paid", method: "online", gateway: "mock" });
    expect(payment!.receiptNo).toMatch(/^AIM-\d{4}-00001$/);
    const e = await Enrolment.findById(enrolmentId).lean();
    expect(e).toMatchObject({ status: "active", source: "online" });
    expect(Math.round((e!.validUntil.getTime() - e!.validFrom.getTime()) / DAY)).toBe(180);
    expect(await hasActiveEnrolment(user.id, input.batchId)).toBe(true);
    expect(await DevEmail.countDocuments({ to: "asha@x.com", subject: /You're enrolled/ })).toBe(1);
    await expect(startCheckout(user, input)).rejects.toThrow("You are already enrolled in this batch.");
  });

  it("is safe when activation runs twice at once", async () => {
    const { user, input } = await fixture();
    const order = await startCheckout(user, input);
    const results = await Promise.all([activateEnrolment(order.paymentId), activateEnrolment(order.paymentId), activateEnrolment(order.paymentId)]);
    expect(new Set(results.map((r) => r.enrolmentId)).size).toBe(1);
    expect(results.filter((r) => r.firstActivation)).toHaveLength(1);
    expect(await Enrolment.countDocuments()).toBe(1);
    expect(await DevEmail.countDocuments({ subject: /You're enrolled/ })).toBe(1);
    const e = await Enrolment.findOne().lean();
    expect(Math.round((e!.validUntil.getTime() - Date.now()) / DAY)).toBe(180);
  });

  it("renews from now when expired and extends from validUntil when still active", async () => {
    const { user, input, course, batch } = await fixture();
    const past = new Date(Date.now() - 10 * DAY);
    await Enrolment.create({ student: user.id, course: course._id, batch: batch._id, validFrom: past, validUntil: past, source: "offline" });
    expect(await hasActiveEnrolment(user.id, input.batchId)).toBe(false);
    await buy(user, input);
    let e = await Enrolment.findOne().lean();
    expect(Math.round((e!.validUntil.getTime() - Date.now()) / DAY)).toBe(180);

    // An offline renewal while still active stacks on top of the current end date.
    const p = await Payment.create({ student: user.id, course: course._id, batch: batch._id, amount: 100, method: "cash" });
    await activateEnrolment(p._id.toString());
    e = await Enrolment.findOne().lean();
    expect(Math.round((e!.validUntil.getTime() - Date.now()) / DAY)).toBe(360);
    expect(e!.source).toBe("offline");
    expect(await Enrolment.countDocuments()).toBe(1);
  });

  it("treats suspended enrolments as no access", async () => {
    const { user, input } = await fixture();
    await buy(user, input);
    await Enrolment.updateOne({}, { $set: { status: "suspended" } });
    expect(await hasActiveEnrolment(user.id, input.batchId)).toBe(false);
  });

  it("enrols free courses without a gateway order", async () => {
    const { user, input } = await fixture({ isFree: true, price: 0 });
    const r = await startCheckout(user, input);
    expect(r).toMatchObject({ free: true, amount: 0, orderId: "" });
    expect(await Payment.findOne().lean()).toMatchObject({ method: "free", status: "paid", amount: 0 });
    expect(await Enrolment.findById(r.enrolmentId).lean()).toMatchObject({ source: "free", status: "active" });
  });

  it("refuses to complete another student's order", async () => {
    const { user, input } = await fixture();
    const order = await startCheckout(user, input);
    const other = { id: new mongoose.Types.ObjectId().toString() };
    await expect(completeCheckout(other, { orderId: order.orderId, gatewayPaymentId: "x", signature: "x" })).rejects.toThrow(/couldn't find this payment/);
  });
});
