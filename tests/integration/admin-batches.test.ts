import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { Batch, Course, Enrolment, ExamCategory, Payment } from "@/lib/db/models";
import { AdminRuleError, NotFoundError } from "@/lib/admin/errors";
import { batchSchema, createBatch, deleteBatch, listBatchesAdmin, updateBatch } from "@/lib/admin/catalog/batches";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const actor = { id: new mongoose.Types.ObjectId().toString(), role: "admin" as const };

describe("batch service", () => {
  it("validates dates", () => {
    expect(batchSchema.safeParse({ name: "A", startDate: "2027-02-01", endDate: "2027-01-01", examDate: "2099-05-12" }).success).toBe(false);
    expect(batchSchema.safeParse({ name: "A", startDate: "", examDate: "2099-05-12" }).success).toBe(false);
    expect(batchSchema.parse({ name: "A", startDate: "2027-02-01", endDate: "", examDate: "2099-05-12", isOpenForEnrolment: "on", capacity: "" })).toEqual({
      name: "A", startDate: "2027-02-01", endDate: "", examDate: "2099-05-12", isOpenForEnrolment: true, capacity: null,
    });
  });

  it("creates, lists in start order, updates and deletes", async () => {
    const cat = await ExamCategory.create({ name: "X", shortName: "X", slug: "x" });
    const course = await Course.create({ title: "C", slug: "c", examCategory: cat._id, price: 1 });
    const cid = course._id.toString();
    const late = await createBatch(cid, batchSchema.parse({ name: "Evening", startDate: "2027-03-01", examDate: "2099-05-12", isOpenForEnrolment: "on" }), actor);
    await createBatch(cid, batchSchema.parse({ name: "Morning", startDate: "2027-01-05", endDate: "2027-06-30", examDate: "2099-05-12", capacity: "60" }), actor);
    expect(await listBatchesAdmin(cid)).toMatchObject([
      { name: "Morning", startDate: "2027-01-05", endDate: "2027-06-30", isOpenForEnrolment: false, capacity: 60 },
      { name: "Evening", startDate: "2027-03-01", endDate: "", isOpenForEnrolment: true },
    ]);
    expect((await Batch.findById(late).lean())!.startDate.toISOString()).toBe("2027-02-28T18:30:00.000Z");
    await updateBatch(late, batchSchema.parse({ name: "Evening batch", startDate: "2027-03-02", examDate: "2099-05-12" }), actor);
    expect((await listBatchesAdmin(cid))[1]).toMatchObject({ name: "Evening batch", isOpenForEnrolment: false });
    await deleteBatch(late, actor);
    await expect(deleteBatch(late, actor)).rejects.toBeInstanceOf(NotFoundError);
    await expect(createBatch(new mongoose.Types.ObjectId().toString(), batchSchema.parse({ name: "A", startDate: "2027-01-01", examDate: "2099-05-12" }), actor)).rejects.toBeInstanceOf(NotFoundError);
  });
  it("refuses to delete a batch with enrolled students or payments", async () => {
    const cat = await ExamCategory.create({ name: "X", shortName: "X", slug: "x" });
    const course = await Course.create({ title: "C", slug: "c", examCategory: cat._id, price: 1 });
    const cid = course._id.toString();
    const enrolled = await createBatch(cid, batchSchema.parse({ name: "Enrolled", startDate: "2027-01-01", examDate: "2099-05-12" }), actor);
    const paid = await createBatch(cid, batchSchema.parse({ name: "Paid", startDate: "2027-01-01", examDate: "2099-05-12" }), actor);
    const student = new mongoose.Types.ObjectId();
    await Enrolment.create({ student, course: cid, batch: enrolled, status: "expired", validFrom: new Date(), validUntil: new Date(), source: "offline" });
    await Payment.create({ student, course: cid, batch: enrolled, alsoUnlocks: [{ course: cid, batch: paid }], amount: 100, method: "cash", status: "refunded" });

    await expect(deleteBatch(enrolled, actor)).rejects.toThrow(/1 student is enrolled in this batch/);
    await expect(deleteBatch(paid, actor)).rejects.toBeInstanceOf(AdminRuleError);
    await expect(deleteBatch(paid, actor)).rejects.toThrow(/1 payment names this batch/);
    expect(await Batch.countDocuments({ course: cid })).toBe(2);
  });

  it("needs an exam date that is not past and not before the start", async () => {
    const errors = (over: Record<string, string>) => batchSchema.safeParse({ name: "A", startDate: "2027-02-01", ...over }).error?.flatten().fieldErrors;
    expect(errors({})).toEqual({ examDate: ["Enter the exam date"] });
    expect(errors({ examDate: "2027-01-31" })).toEqual({ examDate: ["The exam must be on or after the start date"] });
    const cat = await ExamCategory.create({ name: "X", shortName: "X", slug: "x" });
    const course = await Course.create({ title: "C", slug: "c", examCategory: cat._id, price: 1 });
    const past = batchSchema.parse({ name: "Old", startDate: "2020-01-01", examDate: "2020-05-12" });
    await expect(createBatch(course._id.toString(), past, actor)).rejects.toThrow(/today or a later date/);
    // An old batch can still be renamed or closed.
    const old = await Batch.create({ course: course._id, name: "Old", startDate: new Date("2020-01-01"), examDate: new Date("2020-05-12T18:29:59.000Z") });
    await updateBatch(old._id.toString(), { ...past, name: "Old batch" }, actor);
    await expect(updateBatch(old._id.toString(), { ...past, examDate: "2020-06-01" }, actor)).rejects.toThrow(/today or a later date/);
  });

  it("moves access with the exam date, only for students whose access ends with the exam", async () => {
    const cat = await ExamCategory.create({ name: "X", shortName: "X", slug: "x" });
    const course = await Course.create({ title: "C", slug: "c", examCategory: cat._id, price: 1 });
    const input = batchSchema.parse({ name: "Fateh", startDate: "2027-01-12", examDate: "2099-05-12" });
    const batch = await createBatch(course._id.toString(), input, actor);
    const old = (await Batch.findById(batch).lean())!.examDate!;
    expect(old.toISOString()).toBe("2099-05-12T18:29:59.000Z");
    const own = new Date("2099-03-01T18:29:59.000Z");
    const make = (over: Record<string, unknown>) =>
      Enrolment.create({ student: new mongoose.Types.ObjectId(), course: course._id, batch, validFrom: new Date(), validUntil: old, followsExam: true, source: "offline", ...over });
    const [follows, ended, custom, refunded] = [await make({}), await make({ status: "expired" }), await make({ validUntil: own, followsExam: false }), await make({ status: "refunded" })];
    expect(await updateBatch(batch, { ...input, examDate: "2099-06-20" }, actor)).toEqual({ moved: 2 });
    const now = new Date("2099-06-20T18:29:59.000Z");
    expect(await Enrolment.findById(follows._id).lean()).toMatchObject({ status: "active", validUntil: now });
    expect(await Enrolment.findById(ended._id).lean()).toMatchObject({ status: "active", validUntil: now });
    expect(await Enrolment.findById(custom._id).lean()).toMatchObject({ validUntil: own });
    expect(await Enrolment.findById(refunded._id).lean()).toMatchObject({ status: "refunded", validUntil: old });
    expect(await updateBatch(batch, { ...input, examDate: "2099-06-20" }, actor)).toEqual({ moved: 0 });
  });
});
