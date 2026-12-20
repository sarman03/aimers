import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { examWorld } from "../helpers/exams";
import { FieldError, NotFoundError } from "@/lib/admin/errors";
import { createChapter, createTopic, listChapterTree } from "@/lib/admin/catalog/chapters";
import { Chapter, Course, TeacherAssignment, Topic } from "@/lib/db/models";
import { coTeachers, outlineSubject, saveCourseSyllabus, teacherCourses, teachesInCourse, teachesSubject, whyTeacherCannotDelete } from "@/lib/teaching/my-courses";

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

describe("teachers sharing a subject", () => {
  it("shows who added what, names the other teachers, and lets each delete only their own", async () => {
    const w = await examWorld();
    await TeacherAssignment.create({ teacher: w.teacher2.id, batch: w.b._id, subjects: [w.bio._id] });
    const mine = await createChapter(w.bio._id.toString(), { name: "Plants", order: 3 }, w.teacher);
    const theirs = await createChapter(w.bio._id.toString(), { name: "Animals", order: 4 }, w.teacher2);
    const theirTopic = await createTopic(mine, { name: "Roots", order: 0 }, w.teacher2);

    const tree = await listChapterTree(w.bio._id.toString());
    const plants = tree.find((c) => c.name === "Plants")!;
    expect(plants.added).toMatchObject({ by: w.teacher.id, byName: "Tara" });
    expect(plants.topics[0].added).toMatchObject({ by: w.teacher2.id, byName: "Tej" });
    // Made before this was recorded: whoever the audit log says, else the Aimers team.
    expect(tree.find((c) => c.name === "Cell")!.added).toMatchObject({ by: null, byName: "the Aimers team" });

    expect(await coTeachers(w.teacher, w.bio._id.toString())).toEqual(["Tej"]);
    expect(await coTeachers(w.teacher2, w.bio._id.toString())).toEqual(["Tara"]);

    expect(await whyTeacherCannotDelete(w.teacher, "chapter", theirs)).toMatch(/only chapters you added/);
    expect(await whyTeacherCannotDelete(w.teacher, "chapter", w.cell._id.toString())).toMatch(/only chapters you added/);
    expect(await whyTeacherCannotDelete(w.teacher, "chapter", mine)).toMatch(/Someone else added topics/);
    expect(await whyTeacherCannotDelete(w.teacher, "topic", theirTopic)).toMatch(/only topics you added/);
    expect(await whyTeacherCannotDelete(w.teacher2, "topic", theirTopic)).toBeNull();
    expect(await whyTeacherCannotDelete(w.teacher2, "chapter", theirs)).toBeNull();
    expect(await whyTeacherCannotDelete(w.admin, "chapter", w.cell._id.toString())).toBeNull();
  });
});
