import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { Batch, Course, ExamCategory } from "@/lib/db/models";
import { AdminRuleError, FieldError } from "@/lib/admin/errors";
import { courseSchema, createCourse, deleteCourse, getCourseAdmin, listCoursesAdmin, updateCourse } from "@/lib/admin/catalog/courses";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const actor = { id: new mongoose.Types.ObjectId().toString(), role: "admin" as const };

async function base(over: Record<string, unknown> = {}) {
  const cat = await ExamCategory.findOne().lean() ?? (await ExamCategory.create({ name: "PAU CET", shortName: "PAU CET", slug: "pau-cet" })).toObject();
  return courseSchema.parse({
    title: "PAU CET Crash Course", slug: "", examCategory: cat._id.toString(), description: "Fast revision",
    highlights: "Live classes\n\nMock tests", syllabus: "# Biology\n- Cells", subjects: [], faculty: [],
    price: "4999", mrp: "6999", validityDays: "", durationText: "3 months", order: "1", isPublished: "on", ...over,
  });
}

describe("course service", () => {
  it("validates price rules", async () => {
    const cat = await ExamCategory.create({ name: "X", shortName: "X", slug: "x" });
    const r = courseSchema.safeParse({ title: "T", examCategory: cat._id.toString(), price: "500", mrp: "400", subjects: [], faculty: [] });
    expect(r.success).toBe(false);
    expect(courseSchema.parse({ title: "T", examCategory: cat._id.toString(), price: "", isFree: "on", subjects: [], faculty: [] })).toMatchObject({ price: 0, isFree: true, validityDays: 365 });
    expect(courseSchema.safeParse({ title: "T", examCategory: cat._id.toString(), price: "100", syllabus: "orphan item", subjects: [], faculty: [] }).success).toBe(false);
  });

  it("creates, lists and updates", async () => {
    const id = await createCourse(await base(), "/media/aaaaaaaaaaaaaaaaaaaaaaaa", actor);
    const row = await getCourseAdmin(id);
    expect(row).toMatchObject({
      slug: "pau-cet-crash-course", highlights: ["Live classes", "Mock tests"], syllabus: [{ title: "Biology", items: ["Cells"] }],
      price: 4999, mrp: 6999, validityDays: 365, thumbnail: "/media/aaaaaaaaaaaaaaaaaaaaaaaa", examCategoryName: "PAU CET", batchCount: 0,
    });
    await updateCourse(id, await base({ title: "New title", slug: "pau-cet-crash-course", isPublished: undefined }), null, actor);
    expect(await Course.findById(id).lean()).toMatchObject({ title: "New title", isPublished: false, thumbnail: null });
    await expect(createCourse(await base({ slug: "pau-cet-crash-course" }), null, actor)).rejects.toBeInstanceOf(FieldError);
    expect(await listCoursesAdmin()).toHaveLength(1);
  });

  it("refuses to delete a course with batches", async () => {
    const id = await createCourse(await base(), null, actor);
    await Batch.create({ course: id, name: "Morning", startDate: new Date() });
    await expect(deleteCourse(id, actor)).rejects.toBeInstanceOf(AdminRuleError);
    await Batch.deleteMany({});
    await deleteCourse(id, actor);
    expect(await Course.countDocuments()).toBe(0);
  });
});
