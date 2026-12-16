import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { Batch, Course, Enrolment, ExamCategory, Payment } from "@/lib/db/models";
import { activateEnrolment } from "@/lib/payments/enrolment";
import { enrolmentState, getMyEnrolment, getReceipt, listMyEnrolments, listMyPayments } from "@/lib/payments/student";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const DAY = 86_400_000;

async function setup() {
  const cat = await ExamCategory.create({ name: "PPMET", shortName: "PPMET", slug: "ppmet" });
  const course = await Course.create({ title: "PPMET Full", slug: "ppmet-full", examCategory: cat._id, price: 2999, validityDays: 10 });
  const batch = await Batch.create({ course: course._id, name: "Evening", startDate: new Date() });
  const users = mongoose.connection.db!.collection("users");
  const a = (await users.insertOne({ name: "A", email: "a@x.com", role: "student", mobile: "9876543210" })).insertedId;
  const b = (await users.insertOne({ name: "B", email: "b@x.com", role: "student" })).insertedId;
  const pay = await Payment.create({ student: a, course: course._id, batch: batch._id, amount: 299_900, method: "bank_transfer", reference: "UTR123" });
  const { enrolmentId } = await activateEnrolment(pay._id.toString());
  await Payment.create({ student: a, course: course._id, batch: batch._id, amount: 299_900, method: "online" }); // abandoned checkout
  return { a: a.toString(), b: b.toString(), paymentId: pay._id.toString(), enrolmentId };
}

describe("student payments and enrolments", () => {
  it("lists only the student's own records and hides abandoned checkouts", async () => {
    const { a, b, enrolmentId } = await setup();
    const mine = await listMyEnrolments(a);
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ id: enrolmentId, state: "expiring", course: { title: "PPMET Full" }, batch: { name: "Evening" } });
    expect(await listMyEnrolments(b)).toEqual([]);
    const payments = await listMyPayments(a);
    expect(payments).toHaveLength(1);
    expect(payments[0]).toMatchObject({ amount: 299_900, method: "bank_transfer", status: "paid", course: "PPMET Full" });
    expect(await listMyPayments(b)).toEqual([]);
    expect(await getMyEnrolment(b, enrolmentId)).toBeNull();
    expect(await getMyEnrolment(a, "not-an-id")).toBeNull();
  });

  it("shows a receipt to its owner only, and never for unpaid payments", async () => {
    const { a, b, paymentId } = await setup();
    const r = await getReceipt(paymentId, { studentId: a });
    expect(r).toMatchObject({ reference: "UTR123", student: { name: "A", email: "a@x.com", mobile: "9876543210" } });
    expect(r!.receiptNo).toMatch(/^AIM-/);
    expect(await getReceipt(paymentId, { studentId: b })).toBeNull();
    const unpaid = await Payment.findOne({ status: "created" }).lean();
    expect(await getReceipt(unpaid!._id.toString())).toBeNull();
    expect(await getReceipt(paymentId)).not.toBeNull(); // admin view
  });

  it("works out the display state", async () => {
    const now = new Date();
    expect(enrolmentState({ status: "active", validUntil: new Date(now.getTime() + 40 * DAY) }, now)).toEqual({ state: "active", daysLeft: 40 });
    expect(enrolmentState({ status: "active", validUntil: new Date(now.getTime() + 3 * DAY) }, now)).toEqual({ state: "expiring", daysLeft: 3 });
    expect(enrolmentState({ status: "active", validUntil: new Date(now.getTime() - DAY) }, now).state).toBe("expired");
    expect(enrolmentState({ status: "suspended", validUntil: new Date(now.getTime() + DAY) }, now).state).toBe("suspended");
    await Enrolment.deleteMany({});
  });
});
