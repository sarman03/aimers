import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { AuditLog, Batch, Course, Enrolment, ExamCategory, Payment } from "@/lib/db/models";
import { exportPaymentsCsv, listPaymentsAdmin, offlinePaymentSchema, paymentStats, recordOfflinePayment, toCsv } from "@/lib/admin/payments/payments";
import { FieldError } from "@/lib/admin/errors";
import { todayInIndia } from "@/lib/auth/age";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const actor = { id: new mongoose.Types.ObjectId().toString(), role: "admin" as const };

async function setup() {
  const cat = await ExamCategory.create({ name: "PAU CET", shortName: "PAU CET", slug: "pau-cet" });
  const course = await Course.create({ title: "Crash", slug: "crash", examCategory: cat._id, price: 5000, validityDays: 30 });
  const batch = await Batch.create({ course: course._id, name: "Morning", startDate: new Date() });
  return { batchId: batch._id.toString() };
}

const input = (batchId: string, over: Record<string, unknown> = {}) =>
  offlinePaymentSchema.parse({ studentEmail: "New@Student.com", studentName: "Navdeep", batchId, amount: "4500", method: "upi_offline", paidOn: todayInIndia(), reference: "UPI-991", note: "", ...over });

describe("admin payments", () => {
  it("validates the offline payment form", () => {
    const r = offlinePaymentSchema.safeParse({ studentEmail: "x", batchId: "", amount: "0", method: "bitcoin", paidOn: "2999-01-01" });
    expect(r.success).toBe(false);
    const keys = Object.keys(r.error!.flatten().fieldErrors);
    expect(keys).toEqual(expect.arrayContaining(["studentEmail", "batchId", "amount", "method", "paidOn"]));
  });

  it("creates the student, records the payment and activates the enrolment", async () => {
    const { batchId } = await setup();
    const r = await recordOfflinePayment(input(batchId), actor);
    expect(r).toMatchObject({ createdStudent: true, extended: false });
    const user = await mongoose.connection.db!.collection("users").findOne({ email: "new@student.com" });
    expect(user).toMatchObject({ role: "student", name: "Navdeep", emailVerified: true });
    expect(await Payment.findById(r.paymentId).lean()).toMatchObject({ amount: 450_000, status: "paid", method: "upi_offline", reference: "UPI-991" });
    expect(await Enrolment.findOne({ student: user!._id }).lean()).toMatchObject({ status: "active", source: "offline" });
    expect(await AuditLog.countDocuments({ action: "payment.offline_recorded" })).toBe(1);

    const again = await recordOfflinePayment(input(batchId, { studentName: "" }), actor);
    expect(again).toMatchObject({ createdStudent: false, extended: true, studentId: r.studentId });
  });

  it("refuses staff emails and unknown emails without a name", async () => {
    const { batchId } = await setup();
    await mongoose.connection.db!.collection("users").insertOne({ email: "t@x.com", name: "T", role: "teacher" });
    await expect(recordOfflinePayment(input(batchId, { studentEmail: "t@x.com" }), actor)).rejects.toThrow(FieldError);
    await expect(recordOfflinePayment(input(batchId, { studentName: "" }), actor)).rejects.toThrow(/Enter the student's name/);
    expect(await Payment.countDocuments()).toBe(0);
  });

  it("filters, searches and totals payments", async () => {
    const { batchId } = await setup();
    await recordOfflinePayment(input(batchId), actor);
    const b = await Batch.findById(batchId).lean();
    await Payment.create({ student: new mongoose.Types.ObjectId(), course: b!.course, batch: b!._id, amount: 100, method: "online" });
    expect((await listPaymentsAdmin({ status: "all" })).total).toBe(2);
    expect((await listPaymentsAdmin({ status: "created" })).total).toBe(1);
    const found = await listPaymentsAdmin({ status: "all", q: "navdeep" });
    expect(found.rows.map((r) => r.student.email)).toEqual(["new@student.com"]);
    expect((await listPaymentsAdmin({ status: "all", q: "UPI-991" })).total).toBe(1);
    const stats = await paymentStats();
    expect(stats).toMatchObject({ revenueToday: 450_000, revenueMonth: 450_000, activeEnrolments: 1 });
    expect(stats.recent).toHaveLength(1);
  });

  it("writes spreadsheet-safe CSV", async () => {
    expect(toCsv([["=SUM(A1)", 'He said "hi"', 5]])).toBe(`"'=SUM(A1)","He said ""hi""","5"\r\n`);
    expect(toCsv([["-1+1", -2.5]])).toBe(`"'-1+1","-2.5"\r\n`); // numbers can't be formulas
    const { batchId } = await setup();
    await recordOfflinePayment(input(batchId), actor);
    const csv = await exportPaymentsCsv({ status: "paid" });
    expect(csv.split("\r\n")[0]).toContain('"Receipt no"');
    expect(csv).toContain('"new@student.com"');
    expect(csv).toContain('"4500"');
  });
});
