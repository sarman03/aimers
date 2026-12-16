import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { Chapter, Course, ExamCategory, Topic } from "@/lib/db/models";
import { AdminRuleError, FieldError } from "@/lib/admin/errors";
import { createSubject, deleteSubject, listSubjectsAdmin, subjectSchema, updateSubject } from "@/lib/admin/catalog/subjects";
import { chapterSchema, createChapter, createTopic, deleteChapter, listChapterTree, updateChapter } from "@/lib/admin/catalog/chapters";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const actor = { id: new mongoose.Types.ObjectId().toString(), role: "admin" as const };

describe("subjects, chapters and topics", () => {
  it("creates a subject linked to categories and rejects duplicate names", async () => {
    const cat = await ExamCategory.create({ name: "PAU CET", shortName: "PAU CET", slug: "pau-cet" });
    const id = await createSubject(subjectSchema.parse({ name: "Biology", examCategories: [cat._id.toString()] }), actor);
    expect(await listSubjectsAdmin()).toMatchObject([{ id, name: "Biology", examCategoryNames: ["PAU CET"], chapterCount: 0 }]);
    await expect(createSubject(subjectSchema.parse({ name: "Biology", examCategories: [] }), actor)).rejects.toBeInstanceOf(FieldError);
    await updateSubject(id, subjectSchema.parse({ name: "Biology (Botany + Zoology)", examCategories: [] }), actor);
    expect((await listSubjectsAdmin())[0]).toMatchObject({ name: "Biology (Botany + Zoology)", examCategoryNames: [] });
  });

  it("builds an ordered chapter tree and cascades deletes", async () => {
    const sid = await createSubject(subjectSchema.parse({ name: "Chemistry", examCategories: [] }), actor);
    const c2 = await createChapter(sid, chapterSchema.parse({ name: "Organic", order: "2" }), actor);
    const c1 = await createChapter(sid, chapterSchema.parse({ name: "Atomic structure", order: "1" }), actor);
    await createTopic(c1, chapterSchema.parse({ name: "Bohr model", order: "1" }), actor);
    await expect(createChapter(sid, chapterSchema.parse({ name: "Organic", order: "3" }), actor)).rejects.toBeInstanceOf(FieldError);
    await updateChapter(c2, chapterSchema.parse({ name: "Organic chemistry", order: "2" }), actor);
    expect(await listChapterTree(sid)).toMatchObject([
      { id: c1, name: "Atomic structure", topics: [{ name: "Bohr model" }] },
      { id: c2, name: "Organic chemistry", topics: [] },
    ]);
    await deleteChapter(c1, actor);
    expect(await Topic.countDocuments()).toBe(0);
    await deleteSubject(sid, actor);
    expect(await Chapter.countDocuments()).toBe(0);
  });

  it("refuses to delete a subject used by a course", async () => {
    const cat = await ExamCategory.create({ name: "X", shortName: "X", slug: "x" });
    const sid = await createSubject(subjectSchema.parse({ name: "Physics", examCategories: [] }), actor);
    await Course.create({ title: "C", slug: "c", examCategory: cat._id, price: 1, subjects: [sid] });
    await expect(deleteSubject(sid, actor)).rejects.toBeInstanceOf(AdminRuleError);
  });
});
