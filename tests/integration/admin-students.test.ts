import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { AuditLog, Batch, Course, EmailQueue, Enrolment, ExamCategory, Payment } from "@/lib/db/models";
import { FieldError } from "@/lib/admin/errors";
import { LIFETIME } from "@/lib/access-end";
import { enrolmentUpdateSchema, getStudentAdmin, grantAccess, grantEnrolment, listStudentsAdmin, setStudentStatus, updateEnrolment } from "@/lib/admin/students/students";
import { activateEnrolment, hasActiveEnrolment } from "@/lib/payments/enrolment";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const actor = { id: new mongoose.Types.ObjectId().toString(), role: "admin" as const };
const users = () => mongoose.connection.db!.collection("users");

async function setup() {
  const cat = await ExamCategory.create({ name: "PAU CET", shortName: "PAU CET", slug: "pau-cet" });
  const course = await Course.create({ title: "Crash", slug: "crash", examCategory: cat._id, price: 5000, validityDays: 30 });
  const [a, b] = await Batch.create([
    { course: course._id, name: "Morning", startDate: new Date() },
    { course: course._id, name: "Evening", startDate: new Date() },
  ]);
  const sid = (await users().insertOne({ name: "Simran Kaur", email: "simran@x.com", role: "student", mobile: "9812345678", city: "Ludhiana", createdAt: new Date() })).insertedId;
  await users().insertOne({ name: "Teacher", email: "t@x.com", role: "teacher" });
  return { studentId: sid.toString(), courseId: course._id.toString(), batchA: a._id.toString(), batchB: b._id.toString() };
}

describe("admin students", () => {
  it("lists and searches students only, with active course counts", async () => {
    const s = await setup();
    await grantEnrolment({ studentId: s.studentId, batchId: s.batchA }, actor);
    const all = await listStudentsAdmin({});
    expect(all.rows.map((r) => r.email)).toEqual(["simran@x.com"]);
    expect(all.rows[0].activeCourses).toBe(1);
    expect((await listStudentsAdmin({ q: "ludhi" })).total).toBe(1);
    expect((await listStudentsAdmin({ q: "nobody" })).total).toBe(0);
  });

  it("grants, extends, suspends, reactivates and moves enrolments", async () => {
    const s = await setup();
    const id = await grantEnrolment({ studentId: s.studentId, batchId: s.batchA }, actor);
    let e = await Enrolment.findById(id).lean();
    expect(e).toMatchObject({ source: "admin_grant", status: "active", payment: null });
    expect(e!.validUntil).toEqual(LIFETIME); // no date chosen, whatever the course's own validity

    await updateEnrolment(id, { op: "extend", validUntil: "2030-06-30" }, actor);
    e = await Enrolment.findById(id).lean();
    expect(e!.validUntil.toISOString()).toBe("2030-06-30T18:29:59.000Z");
    await updateEnrolment(id, enrolmentUpdateSchema.parse({ op: "extend", validUntil: "" }), actor);
    expect((await Enrolment.findById(id).lean())!.validUntil).toEqual(LIFETIME);

    await updateEnrolment(id, { op: "suspend" }, actor);
    expect(await hasActiveEnrolment(s.studentId, s.batchA)).toBe(false);
    await updateEnrolment(id, { op: "reactivate" }, actor);
    expect(await hasActiveEnrolment(s.studentId, s.batchA)).toBe(true);

    await updateEnrolment(id, { op: "move", batchId: s.batchB }, actor);
    expect(await hasActiveEnrolment(s.studentId, s.batchB)).toBe(true);
    const other = await grantEnrolment({ studentId: s.studentId, batchId: s.batchA }, actor);
    await expect(updateEnrolment(other, { op: "move", batchId: s.batchB }, actor)).rejects.toThrow(FieldError);
    expect(await AuditLog.countDocuments({ action: /^enrolment\./ })).toBe(7); // the refused move is not audited

    const detail = await getStudentAdmin(s.studentId);
    expect(detail!.enrolments).toHaveLength(2);
    expect(detail).toMatchObject({ name: "Simran Kaur" });
  });

  it("gives free access to the chosen courses for life, keeping the payment on ones the student already has", async () => {
    const s = await setup();
    const cat = await ExamCategory.findOne().lean();
    const c2 = await Course.create({ title: "Nursing", slug: "nursing", examCategory: cat!._id, price: 1, validityDays: 60 });
    const b2 = await Batch.create({ course: c2._id, name: "Fateh", startDate: new Date() });
    const p = await Payment.create({ student: s.studentId, course: s.courseId, batch: s.batchA, amount: 100, method: "cash" });
    await activateEnrolment(p._id.toString());
    const both = { studentId: s.studentId, batchIds: [s.batchA, b2._id.toString()] };
    expect(await grantAccess(both, actor)).toEqual({ granted: 2, skipped: 0 });
    expect(await Enrolment.findOne({ batch: s.batchA }).lean()).toMatchObject({ source: "offline", payment: p._id, validUntil: LIFETIME });
    expect(await hasActiveEnrolment(s.studentId, b2._id.toString())).toBe(true);
    await expect(grantAccess(both, actor)).rejects.toThrow(/already has lifetime access/);
    // One email about both, since both changed.
    const mail = await EmailQueue.find({ kind: "access_granted" }).lean();
    expect(mail).toHaveLength(1);
    expect(mail[0].text).toContain("Crash");
    expect(mail[0].text).toContain("Lifetime access");
    expect(mail[0].text).not.toContain("9999");
  });

  it("a later payment never shortens lifetime access", async () => {
    const s = await setup();
    const id = await grantEnrolment({ studentId: s.studentId, batchId: s.batchA }, actor);
    const p = await Payment.create({ student: s.studentId, course: s.courseId, batch: s.batchA, amount: 100, method: "cash" });
    await activateEnrolment(p._id.toString());
    expect(await Enrolment.findById(id).lean()).toMatchObject({ status: "active", validUntil: LIFETIME, payment: p._id });
  });

  it("refunds the enrolment and its payment and revokes access", async () => {
    const s = await setup();
    const p = await Payment.create({ student: s.studentId, course: s.courseId, batch: s.batchA, amount: 500_000, method: "cash" });
    const { enrolmentId } = await activateEnrolment(p._id.toString());
    await updateEnrolment(enrolmentId, { op: "refund" }, actor);
    expect(await Payment.findById(p._id).lean()).toMatchObject({ status: "refunded" });
    expect(await hasActiveEnrolment(s.studentId, s.batchA)).toBe(false);
    await expect(updateEnrolment(enrolmentId, { op: "reactivate" }, actor)).rejects.toThrow(/refunded/);
    await expect(activateEnrolment(p._id.toString())).rejects.toThrow(/refunded/);
  });

  it("suspending a student signs them out and reactivating restores the account", async () => {
    const s = await setup();
    const sessions = mongoose.connection.db!.collection("sessions");
    await sessions.insertMany([{ userId: new mongoose.Types.ObjectId(s.studentId), token: "a" }, { userId: s.studentId, token: "b" }, { userId: "someone-else", token: "c" }]);
    await setStudentStatus(s.studentId, "suspended", actor);
    expect(await sessions.countDocuments()).toBe(1);
    expect((await users().findOne({ email: "simran@x.com" }))!.status).toBe("suspended");
    await setStudentStatus(s.studentId, "active", actor);
    expect((await users().findOne({ email: "simran@x.com" }))!.status).toBe("active");
    const teacher = await users().findOne({ email: "t@x.com" });
    await expect(setStudentStatus(teacher!._id.toString(), "suspended", actor)).rejects.toThrow();
  });

  it("returns null for an unknown student", async () => {
    expect(await getStudentAdmin("nope")).toBeNull();
  });
});
