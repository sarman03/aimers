import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { examWorld } from "../helpers/exams";
import { FieldError, NotFoundError } from "@/lib/admin/errors";
import { Chapter, Course, Topic } from "@/lib/db/models";
import { outlineSubject, saveCourseSyllabus, teacherCourses, teachesInCourse, teachesSubject } from "@/lib/teaching/my-courses";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

describe("a teacher's courses", () => {
  it("lists their courses, batches, students and subjects with chapter counts", async () => {
    const w = await examWorld();
    await Topic.create({ name: "Mitochondria", chapter: w.cell._id });
    const { courses, subjects } = await teacherCourses(w.teacher.id);
    expect(subjects).toEqual([{ id: w.bio._id.toString(), name: "Biology", chapters: 2, topics: 1 }]);
    expect(courses).toHaveLength(1);
    expect(courses[0]).toMatchObject({ title: "Crash", batches: [{ name: "Morning", students: 1, subjects: [{ name: "Biology" }] }] });
    expect((await teacherCourses(w.teacher2.id)).courses).toEqual([]);
  });

  it("may edit the chapters of subjects they teach only", async () => {
    const w = await examWorld();
    const topic = await Topic.create({ name: "Mitochondria", chapter: w.cell._id });
    const acids = await Chapter.create({ name: "Acids", subject: w.chem._id });
    expect(await teachesSubject(w.teacher, w.bio._id)).toBe(true);
    expect(await teachesSubject(w.teacher, w.chem._id)).toBe(false);
    expect(await teachesSubject(w.teacher2, w.bio._id)).toBe(false);
    expect(await teachesSubject(w.admin, w.chem._id)).toBe(true);
    expect(await outlineSubject("chapter", { parentId: w.bio._id.toString() })).toBe(w.bio._id.toString());
    expect(await outlineSubject("chapter", { id: acids._id.toString() })).toBe(w.chem._id.toString());
    expect(await outlineSubject("topic", { id: topic._id.toString() })).toBe(w.bio._id.toString());
    expect(await outlineSubject("topic", { parentId: w.cell._id.toString() })).toBe(w.bio._id.toString());
    expect(await outlineSubject("topic", { id: "not-an-id" })).toBeNull();
  });

  it("may rewrite the syllabus of courses they teach in", async () => {
    const w = await examWorld();
    expect(await teachesInCourse(w.teacher, w.course._id.toString())).toBe(true);
    await saveCourseSyllabus(w.teacher, w.course._id.toString(), "# Biology\n- Cell\n- Genetics");
    expect((await Course.findById(w.course._id).lean())!.syllabus).toEqual([{ title: "Biology", items: ["Cell", "Genetics"] }]);
    await expect(saveCourseSyllabus(w.teacher, w.course._id.toString(), "- no heading")).rejects.toThrow(FieldError);
    await expect(saveCourseSyllabus(w.teacher2, w.course._id.toString(), "# Hacked")).rejects.toThrow(NotFoundError);
  });
});
