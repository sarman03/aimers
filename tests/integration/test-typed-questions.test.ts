import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { examWorld } from "../helpers/exams";
import { Question, Test } from "@/lib/db/models";
import { createTest } from "@/lib/exams/builder";
import { writeQuestionsForm } from "@/lib/exams/form-action";
import { MAX_QUESTIONS } from "@/lib/exams/schema";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

async function world() {
  const w = await examWorld();
  const id = await createTest(w.details(), w.teacher);
  const key = (await Test.findById(id).lean())!.sections[0].key;
  const form = (texts: string[], over: Record<string, string> = {}) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries({ id, sectionKey: key, subjectId: w.bio._id.toString(), chapterId: "", topicId: "", examCategoryId: "", difficulty: "medium", defaultMarks: "4", defaultNegative: "1", ...over })) fd.append(k, v);
    texts.forEach((text, i) => {
      fd.append("q", `${i}`);
      fd.append(`text_${i}`, text);
      for (const o of ["aaaa", "bbbb"]) { fd.append(`optionId_${i}`, `${o}${i}xyz`); fd.append(`optionText_${i}`, o); fd.append(`optionImage_${i}`, ""); }
      fd.append(`correctOptionId_${i}`, `aaaa${i}xyz`);
    });
    return fd;
  };
  const inTest = async () => (await Test.findById(id).lean())!.sections[0].questions.map((q) => q.questionId.toString());
  return { ...w, id, key, form, inTest };
}

describe("questions typed on the test", () => {
  it("go into the section in order, and into the question bank", async () => {
    const w = await world();
    expect(await writeQuestionsForm(w.teacher, w.form(["One?", "Two?"]))).toEqual({ redirectTo: `/teacher/tests/${w.id}?done=questions_written&n=2` });
    const saved = await Question.find().lean();
    expect(await w.inTest()).toEqual(["One?", "Two?"].map((t) => saved.find((q) => q.text === t)!._id.toString()));
    expect(saved.every((q) => q.defaultMarks === 4 && q.createdBy.toString() === w.teacher.id)).toBe(true);
  });

  it("save nothing when one has a problem or the test can't take them", async () => {
    const w = await world();
    expect(await writeQuestionsForm(w.teacher, w.form(["Fine?", ""]))).toMatchObject({ state: { fieldErrors: { text_1: expect.any(String) } } });
    expect(await writeQuestionsForm(w.teacher2, w.form(["Not theirs?"]))).toMatchObject({ state: { error: expect.any(String) } });
    expect(await writeQuestionsForm(w.teacher, w.form(["No section?"], { sectionKey: "gone" }))).toMatchObject({ state: { error: expect.any(String) } });
    expect(await writeQuestionsForm(w.teacher, w.form(["Not my subject?"], { subjectId: w.chem._id.toString() }))).toMatchObject({ state: { fieldErrors: { subjectId: expect.any(String) } } });
    const q = await w.q();
    const full = Array.from({ length: MAX_QUESTIONS }, (_, i) => ({ key: `k${i}`, questionId: q }));
    await Test.updateOne({ _id: w.id }, { $set: { "sections.0.questions": full } });
    expect(await writeQuestionsForm(w.teacher, w.form(["One too many?"]))).toMatchObject({ state: { error: expect.stringContaining("at most") } });
    await Test.updateOne({ _id: w.id }, { $set: { "sections.0.questions": [], status: "published" } });
    expect(await writeQuestionsForm(w.teacher, w.form(["Too late?"]))).toMatchObject({ state: { error: expect.any(String) } });
    expect(await Question.countDocuments()).toBe(1); // only the one made here
  });
});
