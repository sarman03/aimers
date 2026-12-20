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
    expect(batchSchema.safeParse({ name: "A", startDate: "2027-02-01", endDate: "2027-01-01" }).success).toBe(false);
    expect(batchSchema.safeParse({ name: "A", startDate: "" }).success).toBe(false);
    expect(batchSchema.parse({ name: "A", startDate: "2027-02-01", endDate: "", isOpenForEnrolment: "on", capacity: "" })).toEqual({
      name: "A", startDate: "2027-02-01", endDate: "", isOpenForEnrolment: true, capacity: null,
    });
  });

  it("creates, lists in start order, updates and deletes", async () => {
    const cat = await ExamCategory.create({ name: "X", shortName: "X", slug: "x" });
    const course = await Course.create({ title: "C", slug: "c", examCategory: cat._id, price: 1 });
    const cid = course._id.toString();
    const late = await createBatch(cid, batchSchema.parse({ name: "Evening", startDate: "2027-03-01", isOpenForEnrolment: "on" }), actor);
    await createBatch(cid, batchSchema.parse({ name: "Morning", startDate: "2027-01-05", endDate: "2027-06-30", capacity: "60" }), actor);
    expect(await listBatchesAdmin(cid)).toMatchObject([
      { name: "Morning", startDate: "2027-01-05", endDate: "2027-06-30", isOpenForEnrolment: false, capacity: 60 },
      { name: "Evening", startDate: "2027-03-01", endDate: "", isOpenForEnrolment: true },
    ]);
    expect((await Batch.findById(late).lean())!.startDate.toISOString()).toBe("2027-02-28T18:30:00.000Z");
    await updateBatch(late, batchSchema.parse({ name: "Evening batch", startDate: "2027-03-02" }), actor);
    expect((await listBatchesAdmin(cid))[1]).toMatchObject({ name: "Evening batch", isOpenForEnrolment: false });
    await deleteBatch(late, actor);
    await expect(deleteBatch(late, actor)).rejects.toBeInstanceOf(NotFoundError);
    await expect(createBatch(new mongoose.Types.ObjectId().toString(), batchSchema.parse({ name: "A", startDate: "2027-01-01" }), actor)).rejects.toBeInstanceOf(NotFoundError);
  });
  it("refuses to delete a batch with enrolled students or payments", async () => {
    const cat = await ExamCategory.create({ name: "X", shortName: "X", slug: "x" });
    const course = await Course.create({ title: "C", slug: "c", examCategory: cat._id, price: 1 });
    const cid = course._id.toString();
    const enrolled = await createBatch(cid, batchSchema.parse({ name: "Enrolled", startDate: "2027-01-01" }), actor);
    const paid = await createBatch(cid, batchSchema.parse({ name: "Paid", startDate: "2027-01-01" }), actor);
    const student = new mongoose.Types.ObjectId();
    await Enrolment.create({ student, course: cid, batch: enrolled, status: "expired", validFrom: new Date(), validUntil: new Date(), source: "offline" });
    await Payment.create({ student, course: cid, batch: enrolled, alsoUnlocks: [{ course: cid, batch: paid }], amount: 100, method: "cash", status: "refunded" });

    await expect(deleteBatch(enrolled, actor)).rejects.toThrow(/1 student is enrolled in this batch/);
    await expect(deleteBatch(paid, actor)).rejects.toBeInstanceOf(AdminRuleError);
    await expect(deleteBatch(paid, actor)).rejects.toThrow(/1 payment names this batch/);
    expect(await Batch.countDocuments({ course: cid })).toBe(2);
  });
});
