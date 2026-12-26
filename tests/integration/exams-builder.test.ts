import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { examWorld } from "../helpers/exams";
import { Attempt, Question, Test } from "@/lib/db/models";
import {
  addQuestions, addRandomQuestions, addSection, createTest, deleteTest, duplicateTest, getTestForStaff, listTestsForStaff, moveQuestion,
  publishTest, releaseAnswers, removeQuestion, removeSection, setTestClosed, swapQuestion, testBatchOptions, unpublishTest, updateSection, updateTestDetails,
} from "@/lib/exams/builder";
import { saveTestForm } from "@/lib/exams/form-action";
import { testDetailsSchema } from "@/lib/exams/schema";
import { deleteQuestion, updateQuestion } from "@/lib/questions/questions";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const firstSection = async (id: string) => (await Test.findById(id).lean())!.sections[0];

describe("test details", () => {
  it("validates batches, window and numbers", () => {
    const base = { title: "T", type: "mock", durationMin: "60", showAnswers: "manual", batches: ["a".repeat(24)] };
    expect(testDetailsSchema.safeParse(base).success).toBe(true);
    expect(testDetailsSchema.safeParse({ ...base, batches: [] }).success).toBe(false);
    expect(testDetailsSchema.safeParse({ ...base, batches: [], isFree: "on" }).success).toBe(true);
    expect(testDetailsSchema.safeParse({ ...base, durationMin: "4" }).success).toBe(false);
    expect(testDetailsSchema.safeParse({ ...base, windowStart: "2027-01-10T10:00", windowEnd: "2027-01-10T10:30" }).success).toBe(false); // shorter than 60 min
    expect(testDetailsSchema.safeParse({ ...base, windowStart: "2027-01-10T10:00", windowEnd: "2027-01-10T09:00" }).success).toBe(false);
    const ok = testDetailsSchema.safeParse({ ...base, windowStart: "2027-01-10T10:00", windowEnd: "2027-01-10T11:00", maxAttempts: "" });
    expect(ok.data).toMatchObject({ maxAttempts: 1, passingPercent: null, shuffleQuestions: false });
  });
});

describe("option E", () => {
  it("needs four options each, stays fixed once published, and is copied with blank marks", async () => {
    const w = await examWorld();
    const five = await w.q({ options: ["a", "b", "c", "d", "e"].map((x) => ({ id: `${x}000000`, text: x })), correctOptionId: "a000000" });
    const id = await createTest(w.details({ skipOption: true }), w.admin);
    const s = await firstSection(id);
    await updateSection(id, s.key, { name: "Physics", marksPerQuestion: 1, negativeMarks: 0, blankMarks: 0.25 }, w.admin);
    await addQuestions(id, s.key, [await w.q(), five], w.admin);
    await expect(publishTest(id, w.admin)).rejects.toThrow('Question 2 in "Physics" has 5 options');
    await removeQuestion(id, s.key, (await firstSection(id)).questions[1].key, w.admin);
    await publishTest(id, w.admin);
    await expect(updateTestDetails(id, w.details({ skipOption: false }), w.admin)).rejects.toThrow("only while the test is a draft");
    await updateTestDetails(id, w.details({ skipOption: true, title: "Renamed" }), w.admin);
    const copy = (await getTestForStaff(w.admin, await duplicateTest(id, w.admin)))!;
    expect(copy.form.skipOption).toBe(true);
    expect(copy.sections[0].blankMarks).toBe(0.25);
  });
});

describe("starting from a pattern", () => {
  const form = (over: Record<string, string>) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries({ title: "Paper", area: "series", type: "mock", durationMin: "120", isFree: "on", skipOption: "on", showAnswers: "immediate", ...over })) fd.set(k, v);
    return fd;
  };
  const made = async () => (await Test.findOne({ title: "Paper" }).lean())!;

  it("makes the paper's sections with their marks and question counts, and copies them", async () => {
    const w = await examWorld();
    expect(await saveTestForm(w.admin, form({ pattern: "pau-maths" }))).toHaveProperty("redirectTo");
    const t = await made();
    expect(t.sections.map((s) => [s.name, s.targetQuestions, s.marksPerQuestion, s.negativeMarks])).toEqual([["Physics", 66, 1, 0.25], ["Chemistry", 66, 1, 0.25], ["Mathematics", 34, 2, 0.5]]);
    const copy = (await getTestForStaff(w.admin, await duplicateTest(t._id.toString(), w.admin)))!;
    expect(copy.sections.map((s) => s.targetQuestions)).toEqual([66, 66, 34]);
  });

  it("ignores a pattern it doesn't know", async () => {
    const w = await examWorld();
    await saveTestForm(w.admin, form({ pattern: "neet" }));
    expect((await made()).sections.map((s) => [s.name, s.targetQuestions])).toEqual([["Section 1", null]]);
  });
});

describe("building a test", () => {
  it("adds questions by hand without duplicates, and at random by rule", async () => {
    const w = await examWorld();
    const ids = [await w.q(), await w.q(), await w.q({ isArchived: true })];
    for (let i = 0; i < 6; i++) await w.q({ chapter: w.genetics._id, difficulty: i < 4 ? "hard" : "easy" });
    const id = await createTest(w.details(), w.admin);
    const s = await firstSection(id);
    expect(await addQuestions(id, s.key, [ids[0], ids[1], ids[0], ids[2], "junk"], w.admin)).toEqual({ added: 2, skipped: 3 });
    expect(await addQuestions(id, s.key, [ids[0]], w.admin)).toEqual({ added: 0, skipped: 1 });

    await addSection(id, { name: "Genetics", marksPerQuestion: 4, negativeMarks: 1 }, w.admin);
    const g = (await Test.findById(id).lean())!.sections[1];
    const pick = { subjectId: w.bio._id.toString(), chapterId: w.genetics._id.toString(), topicId: null, difficulty: "hard" as const, count: 3 };
    expect(await addRandomQuestions(id, g.key, pick, w.admin)).toEqual({ added: 3, available: 4 });
    expect(await addRandomQuestions(id, g.key, pick, w.admin)).toEqual({ added: 1, available: 1 });
    expect(await addRandomQuestions(id, g.key, pick, w.admin)).toEqual({ added: 0, available: 0 });
    const t = (await Test.findById(id).lean())!;
    const all = t.sections.flatMap((x) => x.questions.map((q) => q.questionId.toString()));
    expect(new Set(all).size).toBe(all.length);
    expect(t.sections[1].questions).toHaveLength(4);

    // Swap keeps chapter and difficulty: the only unused Genetics questions are easy, so a hard one can't be swapped.
    expect(await swapQuestion(id, g.key, t.sections[1].questions[0].key, w.admin)).toBe(false);
    const spareHard = await w.q({ chapter: w.genetics._id, difficulty: "hard" });
    expect(await swapQuestion(id, g.key, t.sections[1].questions[0].key, w.admin)).toBe(true);
    expect((await Test.findById(id).lean())!.sections[1].questions[0].questionId.toString()).toBe(spareHard);

    await moveQuestion(id, s.key, (await firstSection(id)).questions[1].key, "up", w.admin);
    expect((await firstSection(id)).questions.map((q) => q.questionId.toString())).toEqual([ids[1], ids[0]]);
    await removeQuestion(id, s.key, (await firstSection(id)).questions[0].key, w.admin);
    await updateSection(id, s.key, { name: "Cell", marksPerQuestion: 2, negativeMarks: 0.5 }, w.admin);
    expect(await firstSection(id)).toMatchObject({ name: "Cell", marksPerQuestion: 2, negativeMarks: 0.5 });
    await removeSection(id, g.key, w.admin);
    await expect(removeSection(id, s.key, w.admin)).rejects.toThrow("at least one section");
  });

  it("publishes a snapshot that later bank edits don't change", async () => {
    const w = await examWorld();
    const q1 = await w.q();
    const id = await createTest(w.details(), w.admin);
    const s = await firstSection(id);
    await expect(publishTest(id, w.admin)).rejects.toThrow("Add questions");
    await addQuestions(id, s.key, [q1], w.admin);
    await addSection(id, { name: "Empty", marksPerQuestion: 1, negativeMarks: 0 }, w.admin);
    await expect(publishTest(id, w.admin)).rejects.toThrow('Section "Empty" has no questions');
    await removeSection(id, (await Test.findById(id).lean())!.sections[1].key, w.admin);

    await Question.updateOne({ _id: q1 }, { $set: { isArchived: true } });
    await expect(publishTest(id, w.admin)).rejects.toThrow("1 question has been archived");
    await Question.updateOne({ _id: q1 }, { $set: { isArchived: false } });

    await publishTest(id, w.admin);
    const pub = (await Test.findById(id).lean())!;
    expect(pub.status).toBe("published");
    expect(pub.sections[0].questions[0]).toMatchObject({ version: 1, snapshot: { text: "Question 1", correctOptionId: "b1xx" } });
    await expect(addQuestions(id, s.key, [await w.q()], w.admin)).rejects.toThrow("only be changed while the test is a draft");

    const bank = (await Question.findById(q1).lean())!;
    await updateQuestion(q1, {
      text: "Edited", image: null, options: bank.options.map((o) => ({ id: o.id, text: o.text, image: null })), correctOptionId: "a1xx", explanation: "",
      examCategoryId: null, subjectId: w.bio._id.toString(), chapterId: null, topicId: null, difficulty: "hard", defaultMarks: 1, defaultNegative: 0,
    }, w.admin);
    expect((await Test.findById(id).lean())!.sections[0].questions[0].snapshot).toMatchObject({ text: "Question 1", correctOptionId: "b1xx" });
    // The bank question is now used by a test, so deleting it archives it.
    expect(await deleteQuestion(q1, w.admin)).toBe("archived");
  });

  it("moves between draft, published and closed, and duplicates", async () => {
    const w = await examWorld();
    const id = await createTest(w.details(), w.admin);
    await addQuestions(id, (await firstSection(id)).key, [await w.q()], w.admin);
    await publishTest(id, w.admin);
    await unpublishTest(id, w.admin);
    await publishTest(id, w.admin);
    await Attempt.create({ test: id, student: w.student.id, attemptNo: 1, startedAt: new Date(), deadline: new Date(Date.now() + 60_000) });
    await expect(unpublishTest(id, w.admin)).rejects.toThrow("Close it and duplicate it instead");
    await expect(updateTestDetails(id, w.details({ durationMin: 45 }), w.admin)).rejects.toMatchObject({ field: "durationMin" });
    await updateTestDetails(id, w.details({ title: "Renamed", maxAttempts: 3 }), w.admin);
    await expect(deleteTest(id, w.admin)).rejects.toThrow("Close it instead");
    await setTestClosed(id, true, w.admin);
    await expect(setTestClosed(id, true, w.admin)).rejects.toThrow("Only a published test");
    await releaseAnswers(id, w.admin);
    expect((await Test.findById(id).lean())!).toMatchObject({ status: "closed", title: "Renamed", maxAttempts: 3 });
    expect((await Test.findById(id).lean())!.resultPolicy?.answersReleasedAt).toBeInstanceOf(Date);
    await setTestClosed(id, false, w.admin);

    const copy = await duplicateTest(id, w.admin);
    const c = (await Test.findById(copy).lean())!;
    expect(c).toMatchObject({ title: "Copy of Renamed", status: "draft", windowStart: null });
    expect(c.sections[0].questions[0].snapshot).toBeNull();
    await deleteTest(copy, w.admin);
    expect(await Test.countDocuments()).toBe(1);
  });

  it("keeps teachers to their batches, subjects and own tests", async () => {
    const w = await examWorld();
    await expect(createTest(w.details({ batches: [w.b._id.toString()] }), w.teacher)).rejects.toMatchObject({ field: "batches" });
    await expect(createTest(w.details({ batches: [], isFree: true }), w.teacher)).rejects.toMatchObject({ field: "batches" });
    const mine = await createTest(w.details(), w.teacher);
    const chemQ = await w.q({ subject: w.chem._id, chapter: null });
    const s = await firstSection(mine);
    expect(await addQuestions(mine, s.key, [chemQ, await w.q()], w.teacher)).toEqual({ added: 1, skipped: 1 });
    await expect(addRandomQuestions(mine, s.key, { subjectId: w.chem._id.toString(), chapterId: null, topicId: null, difficulty: null, count: 1 }, w.teacher)).rejects.toMatchObject({ field: "subjectId" });

    const adminTest = await createTest(w.details({ title: "Admin test" }), w.admin);
    const otherBatch = await createTest(w.details({ title: "Evening", batches: [w.b._id.toString()] }), w.admin);
    expect((await listTestsForStaff(w.teacher, "draft", "course")).map((r) => [r.title, r.canManage])).toEqual(expect.arrayContaining([["Cell test", true], ["Admin test", false]]));
    expect((await listTestsForStaff(w.teacher, "draft", "course")).map((r) => r.title)).not.toContain("Evening");
    expect(await getTestForStaff(w.teacher, otherBatch)).toBeNull();
    expect((await getTestForStaff(w.teacher, adminTest))!.canManage).toBe(false);
    await expect(publishTest(adminTest, w.teacher)).rejects.toThrow("Only the teacher who made this test");
    expect(await getTestForStaff(w.teacher2, mine)).toBeNull();
    expect((await testBatchOptions(w.teacher, "course")).map((b) => b.value)).toEqual([w.a._id.toString()]);
    // A teacher may copy an admin's test for their batch.
    const copy = await duplicateTest(adminTest, w.teacher);
    expect((await Test.findById(copy).lean())!.createdBy.toString()).toBe(w.teacher.id);
    expect(mongoose.isValidObjectId(copy)).toBe(true);
  });

  it("describes a test for the builder", async () => {
    const w = await examWorld();
    const id = await createTest(w.details(), w.admin);
    const s = await firstSection(id);
    const q1 = await w.q();
    await addQuestions(id, s.key, [q1, await w.q({ chapter: w.genetics._id })], w.admin);
    await Question.updateOne({ _id: q1 }, { $set: { isArchived: true } });
    const d = (await getTestForStaff(w.admin, id))!;
    expect(d.totals).toEqual({ questions: 2, maxScore: 2 });
    expect(d.sections[0].questions.map((q) => [q.excerpt, q.chapter, q.problem])).toEqual([["Question 1", "Cell", "Archived in the bank"], ["Question 2", "Genetics", null]]);
    expect(d.form).toMatchObject({ title: "Cell test", durationMin: 30, showAnswers: "immediate" });
  });
});
