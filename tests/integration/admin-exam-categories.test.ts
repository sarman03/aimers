import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { AuditLog, Course, ExamCategory, Subject } from "@/lib/db/models";
import { AdminRuleError, FieldError } from "@/lib/admin/errors";
import { createExamCategory, deleteExamCategory, examCategorySchema, listExamCategoriesAdmin, updateExamCategory } from "@/lib/admin/catalog/exam-categories";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const actor = { id: new mongoose.Types.ObjectId().toString(), role: "admin" as const };
const input = (over: Record<string, unknown> = {}) => examCategorySchema.parse({ name: "PAU CET", shortName: "PAU CET", slug: "", description: "", order: "1", isPublished: "on", ...over });

describe("exam category service", () => {
  it("creates with an automatic slug, lists unpublished ones too, and audits", async () => {
    const id = await createExamCategory(input({ isPublished: undefined }), actor);
    const rows = await listExamCategoriesAdmin();
    expect(rows).toMatchObject([{ id, slug: "pau-cet", isPublished: false, courseCount: 0 }]);
    expect(await AuditLog.countDocuments({ action: "exam_category.created", targetId: id })).toBe(1);
  });

  it("reports a duplicate slug on the slug field", async () => {
    await createExamCategory(input(), actor);
    await expect(createExamCategory(input({ name: "Other" , slug: "pau-cet" }), actor)).rejects.toBeInstanceOf(FieldError);
  });

  it("updates fields", async () => {
    const id = await createExamCategory(input(), actor);
    await updateExamCategory(id, input({ name: "PAU CET 2027", slug: "pau-cet", description: "New" }), actor);
    expect(await ExamCategory.findById(id).lean()).toMatchObject({ name: "PAU CET 2027", description: "New" });
    expect(await AuditLog.countDocuments({ action: "exam_category.updated" })).toBe(1);
  });

  it("refuses to delete a category that has courses, otherwise removes it from subjects", async () => {
    const id = await createExamCategory(input(), actor);
    await Subject.create({ name: "Biology", examCategories: [id] });
    await Course.create({ title: "C", slug: "c", examCategory: id, price: 1 });
    await expect(deleteExamCategory(id, actor)).rejects.toBeInstanceOf(AdminRuleError);
    await Course.deleteMany({});
    await deleteExamCategory(id, actor);
    expect(await ExamCategory.countDocuments()).toBe(0);
    expect((await Subject.findOne().lean())!.examCategories).toHaveLength(0);
  });
});
