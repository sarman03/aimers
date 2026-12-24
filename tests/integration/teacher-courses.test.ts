import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { examWorld } from "../helpers/exams";
import { AdminRuleError, FieldError, NotFoundError } from "@/lib/admin/errors";
import { createChapter, createTopic, listChapterTree } from "@/lib/admin/catalog/chapters";
import { Chapter, Course, TeacherAssignment, Topic } from "@/lib/db/models";
import { coTeachers, outlineSubject, saveCourseSyllabus, syllabusSubjects, teacherCourses, teachesSubject, whyTeacherCannotDelete } from "@/lib/teaching/my-courses";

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

  it("may write the syllabus of their own subjects in the course only", async () => {
    const w = await examWorld();
    const id = w.course._id.toString();
    const [bio, chem] = [w.bio._id.toString(), w.chem._id.toString()];
    // Biology isn't on the course's subject list yet, so there is nothing for them to write.
    expect((await teacherCourses(w.teacher.id)).courses[0].syllabus).toEqual([]);
    await expect(saveCourseSyllabus(w.teacher, id, { [bio]: "Cell" })).rejects.toThrow(NotFoundError);

    await Course.updateOne({ _id: id }, { $set: { subjects: [bio, chem], syllabus: [{ subject: chem, items: ["Atoms"] }] } });
    expect([...(await syllabusSubjects(w.teacher, id))]).toEqual([bio]);
    expect((await syllabusSubjects(w.admin, id)).size).toBe(2);
    await saveCourseSyllabus(w.teacher, id, { [bio]: "- Cell\n$Genetics" });
    const saved = async () => (await Course.findById(id).lean())!.syllabus.map((s) => [s.subject.toString(), s.items]);
    expect(await saved()).toEqual([[chem, ["Atoms"]], [bio, ["Cell", "$Genetics"]]]);
    expect((await teacherCourses(w.teacher.id)).courses[0].syllabus).toEqual([{ subjectId: bio, name: "Biology", items: ["Cell", "$Genetics"] }]);

    await expect(saveCourseSyllabus(w.teacher, id, { [chem]: "Mine now" })).rejects.toThrow(AdminRuleError);
    await expect(saveCourseSyllabus(w.teacher, id, { [bio]: "x".repeat(201) })).rejects.toThrow(FieldError);
    await expect(saveCourseSyllabus(w.teacher2, id, { [bio]: "Hacked" })).rejects.toThrow(NotFoundError);

    await saveCourseSyllabus(w.teacher, id, { [bio]: "" });
    expect(await saved()).toEqual([[chem, ["Atoms"]]]);
  });

  it("keeps both syllabuses when two teachers save at the same moment", async () => {
    const w = await examWorld();
    const id = w.course._id.toString();
    await Course.updateOne({ _id: id }, { $set: { subjects: [w.bio._id, w.chem._id] } });
    await TeacherAssignment.create({ teacher: w.teacher2.id, batch: w.b._id, subjects: [w.chem._id] });
    await Promise.all([
      saveCourseSyllabus(w.teacher, id, { [w.bio._id.toString()]: "Cell" }),
      saveCourseSyllabus(w.teacher2, id, { [w.chem._id.toString()]: "Atoms" }),
    ]);
    expect((await Course.findById(id).lean())!.syllabus.map((s) => s.items[0]).sort()).toEqual(["Atoms", "Cell"]);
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
