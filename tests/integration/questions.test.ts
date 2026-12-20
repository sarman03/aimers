import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { AuditLog, Batch, Chapter, Course, ExamCategory, Question, QuestionHistory, Subject, TeacherAssignment, Topic } from "@/lib/db/models";
import {
  createQuestion, deleteQuestion, getQuestion, listQuestions, questionFormOptions, questionHistory, setQuestionArchived, updateQuestion,
} from "@/lib/questions/questions";
import { saveNewQuestionsForm } from "@/lib/questions/form-action";
import { questionFromForm, questionSchema, type QuestionInput } from "@/lib/questions/schema";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

async function setup() {
  const exam = await ExamCategory.create({ name: "PAU CET", shortName: "PAU CET", slug: "pau-cet" });
  const course = await Course.create({ title: "Crash", slug: "crash", examCategory: exam._id, price: 1 });
  const batch = await Batch.create({ course: course._id, name: "Morning", startDate: new Date() });
  const [bio, chem] = await Subject.create([{ name: "Biology" }, { name: "Chemistry" }]);
  const cell = await Chapter.create({ name: "Cell", subject: bio._id });
  const mito = await Topic.create({ name: "Mitochondria", chapter: cell._id });
  const acids = await Chapter.create({ name: "Acids", subject: chem._id });
  const users = mongoose.connection.db!.collection("users");
  const ins = async (doc: Record<string, unknown>) => (await users.insertOne(doc)).insertedId.toString();
  const admin = { id: await ins({ email: "a@x.com", name: "Asha Admin", role: "admin" }), role: "admin" as const };
  const teacher = { id: await ins({ email: "t@x.com", name: "Tara Teacher", role: "teacher" }), role: "teacher" as const };
  const teacher2 = { id: await ins({ email: "t2@x.com", name: "Tej Teacher", role: "teacher" }), role: "teacher" as const };
  await TeacherAssignment.create({ teacher: teacher.id, batch: batch._id, subjects: [bio._id] });
  await TeacherAssignment.create({ teacher: teacher2.id, batch: batch._id, subjects: [bio._id] });
  const input = (over: Partial<QuestionInput> = {}): QuestionInput => ({
    text: "Which organelle is the powerhouse of the cell?",
    image: null,
    options: [
      { id: "aaaa1111", text: "Nucleus", image: null },
      { id: "bbbb2222", text: "Mitochondria", image: null },
      { id: "cccc3333", text: "Ribosome", image: null },
      { id: "dddd4444", text: "Golgi body", image: null },
    ],
    correctOptionId: "bbbb2222",
    explanation: "Mitochondria make ATP.",
    examCategoryId: exam._id.toString(),
    subjectId: bio._id.toString(),
    chapterId: cell._id.toString(),
    topicId: mito._id.toString(),
    difficulty: "easy",
    defaultMarks: 4,
    defaultNegative: 1,
    ...over,
  });
  return { exam, bio, chem, cell, mito, acids, admin, teacher, teacher2, input };
}

describe("question form", () => {
  const base = {
    text: "  Line one\r\nLine two  ", subjectId: "a".repeat(24), difficulty: "medium",
    optionId: ["aaaa1111", "bbbb2222"], optionText: ["Yes", ""], optionImage: ["", "/media/" + "b".repeat(24) + "-" + "c".repeat(24)],
    correctOptionId: "bbbb2222", defaultMarks: "", defaultNegative: "0.25",
  };
  it("builds options from the form and keeps line breaks", () => {
    const r = questionSchema.safeParse(questionFromForm(base));
    expect(r.success).toBe(true);
    expect(r.data).toMatchObject({ text: "Line one\nLine two", defaultMarks: 1, defaultNegative: 0.25 });
    expect(r.data!.options[1]).toEqual({ id: "bbbb2222", text: "", image: "/media/" + "b".repeat(24) + "-" + "c".repeat(24) });
  });
  it("rejects bad questions", () => {
    const bad = (over: Record<string, unknown>) => questionSchema.safeParse(questionFromForm({ ...base, ...over })).success;
    expect(bad({ optionId: ["aaaa1111"], optionText: ["x"], optionImage: [""] })).toBe(false);
    expect(bad({ optionText: ["Yes", ""], optionImage: ["", ""] })).toBe(false); // option 2 empty: left out, leaving one
    expect(bad({ correctOptionId: "zzzz9999" })).toBe(false);
    expect(bad({ optionId: ["aaaa1111", "aaaa1111"] })).toBe(false);
    expect(bad({ optionImage: ["", "javascript:alert(1)"] })).toBe(false);
    expect(bad({ defaultNegative: "0.3" })).toBe(false);
    expect(bad({ text: "   " })).toBe(false);
  });
});

describe("question bank", () => {
  it("creates, versions edits and keeps history", async () => {
    const s = await setup();
    const id = await createQuestion(s.input(), s.admin);
    expect(await updateQuestion(id, s.input(), s.admin)).toEqual({ version: 1, changed: false });
    expect(await updateQuestion(id, s.input({ difficulty: "medium", text: "What is the powerhouse of the cell?" }), s.admin)).toEqual({ version: 2, changed: true });
    expect(await updateQuestion(id, s.input({ correctOptionId: "aaaa1111", difficulty: "medium", text: "What is the powerhouse of the cell?" }), s.admin)).toEqual({ version: 3, changed: true });
    const q = await Question.findById(id).lean();
    expect(q).toMatchObject({ version: 3, correctOptionId: "aaaa1111" });
    const hist = await questionHistory(id);
    expect(hist.map((h) => [h.version, h.editedBy])).toEqual([[2, "Asha Admin"], [1, "Asha Admin"]]);
    expect(hist[1].text).toBe("Which organelle is the powerhouse of the cell?");
    expect(hist[1].options.find((o) => o.correct)?.text).toBe("Mitochondria");
    expect(await AuditLog.countDocuments({ targetId: id })).toBe(3);
  });

  it("checks the classification", async () => {
    const s = await setup();
    await expect(createQuestion(s.input({ chapterId: s.acids._id.toString(), topicId: null }), s.admin)).rejects.toMatchObject({ field: "chapterId" });
    await expect(createQuestion(s.input({ chapterId: null }), s.admin)).rejects.toMatchObject({ field: "topicId" });
    await expect(createQuestion(s.input({ examCategoryId: new mongoose.Types.ObjectId().toString() }), s.admin)).rejects.toMatchObject({ field: "examCategoryId" });
  });

  it("keeps teachers to their subjects; only authors archive or delete", async () => {
    const s = await setup();
    await expect(createQuestion(s.input({ subjectId: s.chem._id.toString(), chapterId: null, topicId: null }), s.teacher)).rejects.toMatchObject({ field: "subjectId" });
    const mine = await createQuestion(s.input(), s.teacher);
    const chemQ = await createQuestion(s.input({ subjectId: s.chem._id.toString(), chapterId: null, topicId: null }), s.admin);

    expect((await listQuestions(s.teacher)).rows.map((r) => r.id)).toEqual([mine]);
    expect(await getQuestion(s.teacher, chemQ)).toBeNull();
    await expect(updateQuestion(chemQ, s.input(), s.teacher)).rejects.toThrow("subjects you teach");
    await expect(updateQuestion(mine, s.input({ subjectId: s.chem._id.toString(), chapterId: null, topicId: null }), s.teacher)).rejects.toMatchObject({ field: "subjectId" });

    // A colleague with the same subject may edit, but not archive or delete.
    expect((await updateQuestion(mine, s.input({ difficulty: "hard" }), s.teacher2)).version).toBe(2);
    await expect(setQuestionArchived(mine, true, s.teacher2)).rejects.toThrow("questions you wrote");
    await expect(deleteQuestion(mine, s.teacher2)).rejects.toThrow("questions you wrote");
    expect((await getQuestion(s.teacher2, mine))!.canDelete).toBe(false);

    const opts = await questionFormOptions(s.teacher);
    expect(opts.subjects.map((x) => x.label)).toEqual(["Biology"]);
    expect(opts.chapters.map((x) => x.label)).toEqual(["Cell"]);
    expect(opts.authors).toEqual([]);
    expect((await questionFormOptions(s.admin)).authors.map((a) => a.label)).toEqual(["Asha Admin", "Tara Teacher"]);
  });

  it("archives instead of deleting a question a test uses", async () => {
    const s = await setup();
    const used = await createQuestion(s.input(), s.admin);
    const free = await createQuestion(s.input(), s.admin);
    await updateQuestion(free, s.input({ difficulty: "hard" }), s.admin);
    await mongoose.connection.db!.collection("tests").insertOne({ sections: [{ questions: [{ questionId: new mongoose.Types.ObjectId(used), version: 1 }] }] });
    expect(await deleteQuestion(used, s.admin)).toBe("archived");
    expect(await Question.findById(used).lean()).toMatchObject({ isArchived: true });
    expect(await deleteQuestion(free, s.admin)).toBe("deleted");
    expect(await QuestionHistory.countDocuments({ question: free })).toBe(0);

    expect((await listQuestions(s.admin)).total).toBe(0);
    expect((await listQuestions(s.admin, { archived: true })).total).toBe(1);
    await setQuestionArchived(used, false, s.admin);
    expect((await listQuestions(s.admin)).total).toBe(1);
  });

  it("filters by text, classification, difficulty and author", async () => {
    const s = await setup();
    await createQuestion(s.input(), s.admin);
    await createQuestion(s.input({ text: "pH of pure water?", subjectId: s.chem._id.toString(), chapterId: s.acids._id.toString(), topicId: null, difficulty: "medium" }), s.admin);
    await createQuestion(s.input({ text: "Name the site of photosynthesis.", options: s.input().options.map((o, i) => (i === 0 ? { ...o, text: "Chloroplast" } : o)), correctOptionId: "aaaa1111", difficulty: "hard" }), s.teacher);
    const t = async (f: Parameters<typeof listQuestions>[1]) => (await listQuestions(s.admin, f)).rows.map((r) => r.excerpt).sort();
    expect(await t({ q: "chloroplast" })).toEqual(["Name the site of photosynthesis."]);
    expect(await t({ subject: s.chem._id.toString() })).toEqual(["pH of pure water?"]);
    expect(await t({ topic: s.mito._id.toString() })).toHaveLength(2);
    expect(await t({ difficulty: "hard" })).toEqual(["Name the site of photosynthesis."]);
    expect(await t({ author: s.teacher.id })).toEqual(["Name the site of photosynthesis."]);
    expect(await t({ from: "2099-01-01" })).toEqual([]);
    const row = (await listQuestions(s.admin, { subject: s.chem._id.toString() })).rows[0];
    expect(row).toMatchObject({ subject: "Chemistry", chapter: "Acids", exam: "PAU CET", difficultyLabel: "Medium", author: "Asha Admin", version: 1 });
  });
});

describe("adding several questions at once", () => {
  /** The New question page's form: shared fields once, each question's fields ending in _<key>. */
  function form(s: Awaited<ReturnType<typeof setup>>, cards: Record<string, { text: string; correct?: string; options?: string[] }>, shared: Record<string, string> = {}) {
    const fd = new FormData();
    const fields = { subjectId: s.bio._id.toString(), examCategoryId: "", chapterId: s.cell._id.toString(), topicId: "", difficulty: "hard", defaultMarks: "4", defaultNegative: "1", ...shared };
    for (const [k, v] of Object.entries(fields)) fd.append(k, v);
    for (const [key, c] of Object.entries(cards)) {
      fd.append("q", key);
      fd.append(`text_${key}`, c.text);
      fd.append(`image_${key}`, "");
      (c.options ?? ["Yes", "No"]).forEach((o, i) => {
        fd.append(`optionId_${key}`, `opt${key}x${i}aa`.slice(0, 8));
        fd.append(`optionText_${key}`, o);
        fd.append(`optionImage_${key}`, "");
      });
      if (c.correct !== "") fd.append(`correctOptionId_${key}`, c.correct ?? `opt${key}x0aa`.slice(0, 8));
      fd.append(`explanation_${key}`, "");
    }
    return fd;
  }

  it("saves them all with the shared subject, chapter and marks", async () => {
    const s = await setup();
    const r = await saveNewQuestionsForm(s.teacher, form(s, { 1: { text: "First question?" }, 2: { text: "Second question?" }, 5: { text: "Third question?" } }), "/teacher/questions");
    expect(r).toEqual({ redirectTo: "/teacher/questions?done=questions_created&n=3" });
    const saved = await Question.find().sort({ _id: 1 }).lean();
    expect(saved.map((q) => q.text)).toEqual(["First question?", "Second question?", "Third question?"]);
    expect(saved.every((q) => q.subject.equals(s.bio._id) && q.chapter!.equals(s.cell._id) && q.difficulty === "hard" && q.defaultMarks === 4)).toBe(true);
    expect(await AuditLog.countDocuments({ action: "question.created" })).toBe(3);
  });

  it("one question goes to its own page", async () => {
    const s = await setup();
    const r = await saveNewQuestionsForm(s.admin, form(s, { 1: { text: "Only one?" } }), "/admin/questions");
    const id = (await Question.findOne().lean())!._id.toString();
    expect(r).toEqual({ redirectTo: `/admin/questions/${id}?done=questions_created&n=1` });
  });

  it("saves none if one has a problem, and says which", async () => {
    const s = await setup();
    const r = await saveNewQuestionsForm(s.teacher, form(s, { 1: { text: "Fine?" }, 2: { text: "", correct: "" }, 3: { text: "Fine too?", options: ["Only one"] } }), "/t");
    expect("state" in r && r.state.error).toBe("Nothing was saved yet. Please correct the highlighted fields. Questions 2, 3 need fixing.");
    const fe = "state" in r ? r.state.fieldErrors! : {};
    expect(Object.keys(fe).sort()).toEqual(["correctOptionId_2", "options_3", "text_2"]);
    expect(await Question.countDocuments()).toBe(0);
  });

  it("checks the shared subject once: a teacher can't add to a subject they don't teach", async () => {
    const s = await setup();
    const r = await saveNewQuestionsForm(s.teacher, form(s, { 1: { text: "A?" }, 2: { text: "B?" } }, { subjectId: s.chem._id.toString(), chapterId: "" }), "/t");
    expect("state" in r && r.state.fieldErrors).toEqual({ subjectId: "You can only add questions to subjects you teach" });
    const noSubject = await saveNewQuestionsForm(s.teacher, form(s, { 1: { text: "A?" } }, { subjectId: "" }), "/t");
    expect("state" in noSubject && noSubject.state.error).toBe("Nothing was saved yet. Please correct the highlighted fields.");
    expect(await Question.countDocuments()).toBe(0);
  });
});
