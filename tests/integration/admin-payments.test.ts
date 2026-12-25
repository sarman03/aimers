import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { AuditLog, Batch, Course, DevEmail, Enrolment, ExamCategory, Payment } from "@/lib/db/models";
import { exportPaymentsCsv, listPaymentsAdmin, offlinePaymentSchema, paymentStats, recordOfflinePayment, toCsv } from "@/lib/admin/payments/payments";
import { accessOptions } from "@/lib/admin/catalog/access";
import { updateEnrolment } from "@/lib/admin/students/students";
import { countNewRequests, recordEnrolmentRequest } from "@/lib/enrolments/requests";
import { activateEnrolment, hasActiveEnrolment } from "@/lib/payments/enrolment";
import { getReceipt } from "@/lib/payments/student";
import { FieldError } from "@/lib/admin/errors";
import { todayInIndia } from "@/lib/auth/age";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const EXAM = new Date("2099-05-12T18:29:59.000Z");
const actor = { id: new mongoose.Types.ObjectId().toString(), role: "admin" as const };

async function setup() {
  const cat = await ExamCategory.create({ name: "PAU CET", shortName: "PAU CET", slug: "pau-cet" });
  const course = await Course.create({ title: "Crash", slug: "crash", examCategory: cat._id, price: 5000 });
  const batch = await Batch.create({ course: course._id, name: "Morning", startDate: new Date(), examDate: EXAM });
  return { batchId: batch._id.toString() };
}

const input = (batchId: string, over: Record<string, unknown> = {}) =>
  offlinePaymentSchema.parse({ studentEmail: "New@Student.com", studentName: "Navdeep", batchIds: [batchId], amount: "4500", method: "upi_offline", paidOn: todayInIndia(), reference: "UPI-991", note: "", ...over });

describe("admin payments", () => {
  it("validates the offline payment form", () => {
    const r = offlinePaymentSchema.safeParse({ studentEmail: "x", batchIds: [], amount: "0", method: "bitcoin", paidOn: "2999-01-01" });
    expect(r.success).toBe(false);
    const keys = Object.keys(r.error!.flatten().fieldErrors);
    expect(keys).toEqual(expect.arrayContaining(["studentEmail", "batchIds", "amount", "method", "paidOn"]));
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
    expect(await Enrolment.find().lean()).toMatchObject([{ validUntil: EXAM, followsExam: true }]); // a second payment adds no time
  });

  it("unlocks several courses with one payment and one receipt, and closes the student's requests", async () => {
    const { batchId } = await setup();
    const cat = await ExamCategory.findOne().lean();
    const second = await Course.create({ title: "Nursing", slug: "nursing", examCategory: cat!._id, price: 1 });
    const b2 = await Batch.create({ course: second._id, name: "Fateh", startDate: new Date(), examDate: new Date("2099-06-20T18:29:59.000Z") });
    const other = await Batch.create({ course: second._id, name: "Evening", startDate: new Date(Date.now() + 1000), examDate: EXAM });
    expect((await accessOptions()).filter((o) => o.inAll).map((o) => o.batchId).sort()).toEqual([batchId, b2._id.toString()].sort());

    const sid = (await mongoose.connection.db!.collection("users").insertOne({ email: "new@student.com", name: "Navdeep", role: "student" })).insertedId.toString();
    await recordEnrolmentRequest(sid, second._id.toString());
    const r = await recordOfflinePayment(input(batchId, { batchIds: [batchId, b2._id.toString()] }), actor);
    expect(r.studentId).toBe(sid);
    expect(await hasActiveEnrolment(sid, batchId)).toBe(true);
    expect(await hasActiveEnrolment(sid, b2._id.toString())).toBe(true);
    expect(await Payment.countDocuments()).toBe(1);
    expect(await countNewRequests()).toBe(0);
    expect((await getReceipt(r.paymentId))!.course).toBe("Crash + Nursing");
    expect((await DevEmail.findOne({ to: "new@student.com" }).lean())!.subject).toBe("You're enrolled: Crash + Nursing");
    const ends = (await Enrolment.find().sort({ validUntil: 1 }).lean()).map((e) => e.validUntil.toISOString().slice(0, 10));
    expect(ends).toEqual(["2099-05-12", "2099-06-20"]);

    // Running activation again must not extend either course.
    await activateEnrolment(r.paymentId);
    expect((await Enrolment.find().sort({ validUntil: 1 }).lean()).map((e) => e.validUntil.toISOString().slice(0, 10))).toEqual(ends);

    // Moving the second course changes only its own entry; refunding one removes both.
    const e2 = await Enrolment.findOne({ batch: b2._id }).lean();
    await updateEnrolment(e2!._id.toString(), { op: "move", batchId: other._id.toString() }, actor);
    const p = await Payment.findById(r.paymentId).lean();
    expect(p!.batch.toString()).toBe(batchId);
    expect(p!.alsoUnlocks![0].batch.toString()).toBe(other._id.toString());
    await updateEnrolment(e2!._id.toString(), { op: "refund" }, actor);
    expect(await Enrolment.countDocuments({ status: "refunded" })).toBe(2);
  });

  it("refuses two batches of one course and batches that no longer exist", async () => {
    const { batchId } = await setup();
    const b = await Batch.findById(batchId).lean();
    const twin = await Batch.create({ course: b!.course, name: "Evening", startDate: new Date(), examDate: EXAM });
    await expect(recordOfflinePayment(input(batchId, { batchIds: [batchId, twin._id.toString()] }), actor)).rejects.toThrow(/only one batch/);
    await expect(recordOfflinePayment(input(batchId, { batchIds: ["a".repeat(24)] }), actor)).rejects.toThrow(/no longer exists/);
    await Batch.updateOne({ _id: batchId }, { $set: { examDate: null } });
    await expect(recordOfflinePayment(input(batchId), actor)).rejects.toThrow(/no exam date yet/);
    expect(await mongoose.connection.db!.collection("users").countDocuments()).toBe(0); // no account made for a refused payment
    expect(await Payment.countDocuments()).toBe(0);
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
