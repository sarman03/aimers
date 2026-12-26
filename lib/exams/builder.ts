import mongoose, { type Types } from "mongoose";
import type { Actor } from "@/lib/admin/actor";
import { batchLabels } from "@/lib/admin/classes/classes";
import { istDateTime, toDateTimeInput } from "@/lib/admin/dates";
import { AdminRuleError, FieldError, NotFoundError } from "@/lib/admin/errors";
import { writeAudit } from "@/lib/audit/write-audit";
import { seriesBatchIds } from "@/lib/admin/catalog/series-batches";
import { connectDB } from "@/lib/db/connect";
import { Attempt, Batch, Chapter, Course, PlanItem, Question, Subject, Test, type TestDoc } from "@/lib/db/models";
import { DIFFICULTY_LABELS } from "@/lib/questions/labels";
import { inScope, subjectScope } from "@/lib/questions/scope";
import { AREA_TEXT, areaFilter, areaOf, type TestArea } from "./area";
import { TEST_TYPE_LABELS } from "./labels";
import { notifyTestPublished } from "./notify";
import { MAX_QUESTIONS, MAX_SECTIONS, newKey, type RandomPickInput, type SectionInput, type TestDetailsInput } from "./schema";
import { batchScope, canManageTest, canViewTest } from "./scope";
import { SKIP_NEEDS_OPTIONS } from "./skip";

const oid = (id: string | Types.ObjectId) => new mongoose.Types.ObjectId(id.toString());
type LeanTest = TestDoc & { _id: Types.ObjectId; createdAt: Date; updatedAt: Date };
type Item = TestDoc["sections"][number]["questions"][number];

const audit = (actor: Actor, action: string, id: string, meta: Record<string, unknown> = {}) =>
  writeAudit({ actorId: actor.id, actorRole: actor.role, action: `test.${action}`, targetType: "test", targetId: id, meta });

export const hasAttempts = async (id: string | Types.ObjectId) => Boolean(await Attempt.exists({ test: id }));

/** Loads a test the actor may change. `draft` also requires it to still be a draft (questions can change only then). */
async function managed(actor: Actor, id: string, opts: { draft?: boolean } = {}): Promise<LeanTest> {
  if (!mongoose.isValidObjectId(id)) throw new NotFoundError("This test");
  await connectDB();
  const t = await Test.findById(id).lean<LeanTest>();
  if (!t) throw new NotFoundError("This test");
  if (!canManageTest(actor, t)) throw new AdminRuleError("Only the teacher who made this test, or an admin, can change it.");
  if (opts.draft && t.status !== "draft") throw new AdminRuleError("Questions can only be changed while the test is a draft. Move it back to draft first, or duplicate it.");
  return t;
}

async function checkBatches(actor: Actor, batches: string[], area: TestArea) {
  const ids = [...new Set(batches)];
  if (actor.role === "teacher" && ids.length === 0) throw new FieldError("batches", `${AREA_TEXT[area].choose} you teach`);
  if ((await Batch.countDocuments({ _id: { $in: ids } })) !== ids.length) throw new FieldError("batches", "A chosen batch no longer exists");
  const scope = await batchScope(actor);
  if (scope && ids.some((b) => !scope.some((s) => s.toString() === b))) throw new FieldError("batches", "You can only choose your own batches and test series");
  const series = new Set((await seriesBatchIds()).map(String));
  if (ids.some((b) => series.has(b) !== (area === "series"))) {
    throw new FieldError("batches", area === "series" ? "Choose only test series, or make the test for course students only" : "Choose only course batches, or make the test for test series students too");
  }
}

function detailsDoc(input: TestDetailsInput) {
  return {
    area: input.area,
    title: input.title,
    type: input.type,
    instructions: input.instructions,
    batches: [...new Set(input.batches)].map(oid),
    isFree: input.isFree,
    durationMin: input.durationMin,
    windowStart: input.windowStart ? istDateTime(input.windowStart) : null,
    windowEnd: input.windowEnd ? istDateTime(input.windowEnd) : null,
    maxAttempts: input.maxAttempts,
    passingPercent: input.passingPercent,
    shuffleQuestions: input.shuffleQuestions,
    shuffleOptions: input.shuffleOptions,
    skipOption: input.skipOption,
    "resultPolicy.showAnswers": input.showAnswers,
  };
}

export type NewSection = SectionInput & { targetQuestions?: number; questionIds: Types.ObjectId[] };

/** Makes a draft. `sections` come ready-made from an uploaded file; without them the test starts with one empty section. */
export async function createTest(input: TestDetailsInput, actor: Actor, sections: NewSection[] = [{ name: "Section 1", marksPerQuestion: 1, negativeMarks: 0, questionIds: [] }]): Promise<string> {
  await connectDB();
  await checkBatches(actor, input.batches, input.area);
  const d = detailsDoc(input);
  const { "resultPolicy.showAnswers": showAnswers, ...rest } = d;
  const t = await Test.create({
    ...rest,
    resultPolicy: { showAnswers, answersReleasedAt: null },
    sections: sections.map(({ questionIds, ...s }) => ({ key: newKey(), ...s, questions: questionIds.map((questionId) => ({ key: newKey(), questionId })) })),
    createdBy: oid(actor.id),
  });
  await audit(actor, "created", t._id.toString(), { title: input.title, area: input.area });
  return t._id.toString();
}

/** Details can change at any time, except what would make finished attempts unfair once someone has started. */
export async function updateTestDetails(id: string, input: TestDetailsInput, actor: Actor): Promise<void> {
  const t = await managed(actor, id);
  await checkBatches(actor, input.batches, input.area);
  // Publishing checks the questions against it, and attempts already hold it.
  if (t.status !== "draft" && input.skipOption !== Boolean(t.skipOption)) throw new FieldError("skipOption", "Option E can change only while the test is a draft");
  if (t.status !== "draft" && (await hasAttempts(t._id))) {
    if (input.durationMin !== t.durationMin) throw new FieldError("durationMin", "Students have already taken this test, so its duration can't change");
    if (input.shuffleQuestions !== t.shuffleQuestions || input.shuffleOptions !== t.shuffleOptions) throw new FieldError("shuffleQuestions", "Students have already taken this test, so shuffling can't change");
  }
  await Test.updateOne({ _id: id }, { $set: detailsDoc(input) });
  await audit(actor, "updated", id, input.area === areaOf(t) ? {} : { area: input.area });
}

export async function addSection(id: string, input: SectionInput, actor: Actor): Promise<void> {
  const t = await managed(actor, id, { draft: true });
  if (t.sections.length >= MAX_SECTIONS) throw new AdminRuleError(`A test can have at most ${MAX_SECTIONS} sections.`);
  await Test.updateOne({ _id: id, status: "draft" }, { $push: { sections: { key: newKey(), ...input, questions: [] } } });
}

export async function updateSection(id: string, key: string, input: SectionInput, actor: Actor): Promise<void> {
  await managed(actor, id, { draft: true });
  const r = await Test.updateOne(
    { _id: id, status: "draft", "sections.key": key },
    { $set: { "sections.$.name": input.name, "sections.$.marksPerQuestion": input.marksPerQuestion, "sections.$.negativeMarks": input.negativeMarks, "sections.$.blankMarks": input.blankMarks ?? 0 } },
  );
  if (r.matchedCount === 0) throw new NotFoundError("This section");
}

export async function removeSection(id: string, key: string, actor: Actor): Promise<void> {
  const t = await managed(actor, id, { draft: true });
  if (t.sections.length <= 1) throw new AdminRuleError("A test needs at least one section.");
  await Test.updateOne({ _id: id, status: "draft" }, { $pull: { sections: { key } } });
}

const countQuestions = (t: LeanTest) => t.sections.reduce((n, s) => n + s.questions.length, 0);
const existingIds = (t: LeanTest) => t.sections.flatMap((s) => s.questions.map((q) => q.questionId));

function sectionOf(t: LeanTest, key: string) {
  const s = t.sections.find((x) => x.key === key);
  if (!s) throw new NotFoundError("This section");
  return s;
}

/** Adds chosen bank questions to a section, skipping any already in the test, archived, or outside the actor's subjects. */
export async function addQuestions(id: string, sectionKey: string, questionIds: string[], actor: Actor): Promise<{ added: number; skipped: number }> {
  const t = await managed(actor, id, { draft: true });
  sectionOf(t, sectionKey);
  const already = new Set(existingIds(t).map(String));
  const wanted = [...new Set(questionIds)].filter((q) => mongoose.isValidObjectId(q) && !already.has(q));
  const scope = await subjectScope(actor);
  const found = await Question.find({ _id: { $in: wanted }, isArchived: false, ...(scope ? { subject: { $in: scope } } : {}) }, { _id: 1 }).lean();
  const order = new Map(wanted.map((q, i) => [q, i]));
  const ok = found.map((q) => q._id).sort((a, b) => order.get(a.toString())! - order.get(b.toString())!);
  if (countQuestions(t) + ok.length > MAX_QUESTIONS) throw new AdminRuleError(`A test can have at most ${MAX_QUESTIONS} questions.`);
  if (ok.length) {
    await Test.updateOne({ _id: id, status: "draft", "sections.key": sectionKey }, { $push: { "sections.$.questions": { $each: ok.map((q) => ({ key: newKey(), questionId: q })) } } });
  }
  return { added: ok.length, skipped: questionIds.length - ok.length };
}

/** Checks that questions can go into this section, before new ones are written to the bank for it. */
export async function assertCanAddQuestions(id: string, sectionKey: string, count: number, actor: Actor): Promise<void> {
  const t = await managed(actor, id, { draft: true });
  sectionOf(t, sectionKey);
  if (countQuestions(t) + count > MAX_QUESTIONS) throw new AdminRuleError(`A test can have at most ${MAX_QUESTIONS} questions.`);
}

/** Picks questions at random from the bank to match a rule like "Biology › Cell, 10 medium". */
export async function addRandomQuestions(id: string, sectionKey: string, input: RandomPickInput, actor: Actor): Promise<{ added: number; available: number }> {
  const t = await managed(actor, id, { draft: true });
  sectionOf(t, sectionKey);
  if (!inScope(await subjectScope(actor), input.subjectId)) throw new FieldError("subjectId", "You can only use questions from subjects you teach");
  const match: Record<string, unknown> = { subject: oid(input.subjectId), isArchived: false, _id: { $nin: existingIds(t) } };
  if (input.chapterId) match.chapter = oid(input.chapterId);
  if (input.topicId) match.topic = oid(input.topicId);
  if (input.difficulty) match.difficulty = input.difficulty;
  const available = await Question.countDocuments(match);
  const n = Math.min(input.count, available);
  if (countQuestions(t) + n > MAX_QUESTIONS) throw new AdminRuleError(`A test can have at most ${MAX_QUESTIONS} questions.`);
  if (n === 0) return { added: 0, available };
  const picked = await Question.aggregate<{ _id: Types.ObjectId }>([{ $match: match }, { $sample: { size: n } }, { $project: { _id: 1 } }]);
  await Test.updateOne(
    { _id: id, status: "draft", "sections.key": sectionKey },
    { $push: { "sections.$.questions": { $each: picked.map((q) => ({ key: newKey(), questionId: q._id })) } } },
  );
  await audit(actor, "random_pick", id, { ...input, added: picked.length });
  return { added: picked.length, available };
}

export async function removeQuestion(id: string, sectionKey: string, key: string, actor: Actor): Promise<void> {
  await managed(actor, id, { draft: true });
  await Test.updateOne({ _id: id, status: "draft", "sections.key": sectionKey }, { $pull: { "sections.$.questions": { key } } });
}

export async function moveQuestion(id: string, sectionKey: string, key: string, dir: "up" | "down", actor: Actor): Promise<void> {
  const t = await managed(actor, id, { draft: true });
  const list = [...sectionOf(t, sectionKey).questions];
  const i = list.findIndex((q) => q.key === key);
  const j = dir === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  await Test.updateOne({ _id: id, status: "draft", "sections.key": sectionKey }, { $set: { "sections.$.questions": list } });
}

/** Replaces one question with a random unused one of the same subject, chapter and difficulty. */
export async function swapQuestion(id: string, sectionKey: string, key: string, actor: Actor): Promise<boolean> {
  const t = await managed(actor, id, { draft: true });
  const item = sectionOf(t, sectionKey).questions.find((q) => q.key === key);
  if (!item) throw new NotFoundError("This question");
  const q = await Question.findById(item.questionId, { subject: 1, chapter: 1, difficulty: 1 }).lean();
  if (!q) throw new AdminRuleError("This question is no longer in the bank. Remove it instead.");
  const match: Record<string, unknown> = { subject: q.subject, difficulty: q.difficulty, isArchived: false, _id: { $nin: existingIds(t) } };
  if (q.chapter) match.chapter = q.chapter;
  const scope = await subjectScope(actor);
  if (!inScope(scope, q.subject)) throw new AdminRuleError("You can only use questions from subjects you teach.");
  const [pick] = await Question.aggregate<{ _id: Types.ObjectId }>([{ $match: match }, { $sample: { size: 1 } }, { $project: { _id: 1 } }]);
  if (!pick) return false;
  await Test.updateOne(
    { _id: id, status: "draft" },
    { $set: { "sections.$[s].questions.$[q].questionId": pick._id, "sections.$[s].questions.$[q].key": newKey() } },
    { arrayFilters: [{ "s.key": sectionKey }, { "q.key": key }] },
  );
  return true;
}

/** The test adds option E itself, so its questions must stop at D. Questions are numbered as students see them. */
function checkSkipOption(t: LeanTest, byId: Map<string, { options: unknown[] }>): void {
  let n = 0;
  for (const s of t.sections) for (const item of s.questions) {
    n++;
    const has = byId.get(item.questionId.toString())!.options.length;
    if (has !== SKIP_NEEDS_OPTIONS) {
      throw new AdminRuleError(`Question ${n} in "${s.name}" has ${has} options. This test adds option E itself, so each question needs exactly ${SKIP_NEEDS_OPTIONS}.`);
    }
  }
}

/** Copies each question's current content and version into the test, so later bank edits never change it. */
export async function publishTest(id: string, actor: Actor): Promise<void> {
  const t = await managed(actor, id, { draft: true });
  const empty = t.sections.filter((s) => s.questions.length === 0);
  if (countQuestions(t) === 0) throw new AdminRuleError("Add questions before publishing.");
  if (empty.length) throw new AdminRuleError(`Section "${empty[0].name}" has no questions. Add some or remove the section.`);
  if (!t.isFree && t.batches.length === 0) throw new AdminRuleError(`${AREA_TEXT[areaOf(t)].choose}, or make the test free.`);
  if (t.windowEnd && t.windowEnd <= new Date()) throw new AdminRuleError("The test window has already ended. Change the window first.");
  const qs = await Question.find({ _id: { $in: existingIds(t) } }).lean();
  const byId = new Map(qs.map((q) => [q._id.toString(), q]));
  const missing = existingIds(t).filter((qid) => !byId.has(qid.toString()) || byId.get(qid.toString())!.isArchived);
  if (missing.length) throw new AdminRuleError(`${missing.length === 1 ? "1 question has" : `${missing.length} questions have`} been archived or deleted from the bank. Remove or swap ${missing.length === 1 ? "it" : "them"} first.`);
  if (t.skipOption) checkSkipOption(t, byId);
  const sections = t.sections.map((s) => ({
    ...s,
    questions: s.questions.map((item: Item) => {
      const q = byId.get(item.questionId.toString())!;
      return {
        key: item.key,
        questionId: item.questionId,
        version: q.version,
        snapshot: {
          text: q.text, image: q.image ?? null, options: q.options.map((o) => ({ id: o.id, text: o.text ?? "", image: o.image ?? null })),
          correctOptionId: q.correctOptionId, explanation: q.explanation ?? "", subject: q.subject, chapter: q.chapter ?? null, topic: q.topic ?? null, difficulty: q.difficulty,
        },
      };
    }),
  }));
  const r = await Test.updateOne({ _id: id, status: "draft" }, { $set: { sections, status: "published", publishedAt: new Date(), closedAt: null } });
  if (r.matchedCount === 0) throw new AdminRuleError("This test changed while you were publishing it. Reload and try again.");
  let emailed = 0;
  try {
    emailed = await notifyTestPublished(t);
  } catch (err) {
    console.error(`[exams] could not queue emails for test ${id}`, err);
  }
  await audit(actor, "published", id, { questions: countQuestions(t), emailed });
}

export async function unpublishTest(id: string, actor: Actor): Promise<void> {
  const t = await managed(actor, id);
  if (t.status !== "published") throw new AdminRuleError("Only a published test can go back to draft.");
  if (await hasAttempts(t._id)) throw new AdminRuleError("Students have already taken this test, so its questions are fixed. Close it and duplicate it instead.");
  await Test.updateOne({ _id: id, status: "published" }, { $set: { status: "draft", publishedAt: null } });
  await audit(actor, "unpublished", id);
}

export async function setTestClosed(id: string, closed: boolean, actor: Actor): Promise<void> {
  const t = await managed(actor, id);
  if (closed && t.status !== "published") throw new AdminRuleError("Only a published test can be closed.");
  if (!closed && t.status !== "closed") throw new AdminRuleError("Only a closed test can be reopened.");
  await Test.updateOne({ _id: id }, { $set: closed ? { status: "closed", closedAt: new Date() } : { status: "published", closedAt: null } });
  await audit(actor, closed ? "closed" : "reopened", id);
}

export async function releaseAnswers(id: string, actor: Actor): Promise<void> {
  const t = await managed(actor, id);
  if (t.status === "draft") throw new AdminRuleError("Publish the test first.");
  await Test.updateOne({ _id: id }, { $set: { "resultPolicy.answersReleasedAt": new Date() } });
  await audit(actor, "answers_released", id);
}

/**
 * A new draft with the same settings and questions; the window is cleared and questions take their latest version on
 * publish.
 */
export async function duplicateTest(id: string, actor: Actor): Promise<string> {
  if (!mongoose.isValidObjectId(id)) throw new NotFoundError("This test");
  await connectDB();
  const t = await Test.findById(id).lean<LeanTest>();
  const scope = await batchScope(actor);
  if (!t || !canViewTest(actor, t, scope)) throw new NotFoundError("This test");
  const area = areaOf(t);
  const batches = scope ? t.batches.filter((b) => scope.some((s) => s.equals(b))) : t.batches;
  const copy = await Test.create({
    title: `Copy of ${t.title}`.slice(0, 150), type: t.type, area, instructions: t.instructions, batches, isFree: t.isFree, durationMin: t.durationMin,
    windowStart: null, windowEnd: null, maxAttempts: t.maxAttempts, passingPercent: t.passingPercent, shuffleQuestions: t.shuffleQuestions, shuffleOptions: t.shuffleOptions, skipOption: Boolean(t.skipOption),
    resultPolicy: { showAnswers: t.resultPolicy?.showAnswers ?? "immediate", answersReleasedAt: null },
    sections: t.sections.map((s) => ({ key: s.key, name: s.name, marksPerQuestion: s.marksPerQuestion, negativeMarks: s.negativeMarks, blankMarks: s.blankMarks ?? 0, targetQuestions: s.targetQuestions ?? null, questions: s.questions.map((q) => ({ key: q.key, questionId: q.questionId })) })),
    createdBy: oid(actor.id),
  });
  await audit(actor, "duplicated", copy._id.toString(), { from: id, area });
  return copy._id.toString();
}

export async function deleteTest(id: string, actor: Actor): Promise<void> {
  const t = await managed(actor, id);
  if (await hasAttempts(t._id)) throw new AdminRuleError("Students have taken this test, so it can't be deleted. Close it instead.");
  await Test.deleteOne({ _id: id });
  await PlanItem.updateMany({ test: t._id }, { $set: { test: null } }); // a planned test goes back to being only planned
  await audit(actor, "deleted", id, { title: t.title });
}

// ---------- Reading ----------

export type StaffTestRow = {
  id: string; title: string; area: TestArea; typeLabel: string; status: TestDoc["status"]; batches: string[]; isFree: boolean;
  questionCount: number; durationMin: number; windowStart: string | null; windowEnd: string | null; attempts: number; canManage: boolean;
};

export async function listTestsForStaff(actor: Actor, status: TestDoc["status"], area?: TestArea) {
  await connectDB();
  const scope = await batchScope(actor);
  const filter: Record<string, unknown> = { status, ...(area && areaFilter(area)) };
  if (scope) filter.$or = [{ createdBy: oid(actor.id) }, { batches: { $in: scope } }];
  const docs = await Test.find(filter, { "sections.questions.snapshot": 0 }).sort({ windowStart: -1, createdAt: -1 }).limit(200).lean<LeanTest[]>();
  const [labels, counts] = await Promise.all([
    batchLabels(docs.flatMap((d) => d.batches)),
    Attempt.aggregate<{ _id: Types.ObjectId; n: number }>([{ $match: { test: { $in: docs.map((d) => d._id) } } }, { $group: { _id: "$test", n: { $sum: 1 } } }]),
  ]);
  const n = new Map(counts.map((c) => [c._id.toString(), c.n]));
  return docs.map<StaffTestRow>((d) => ({
    id: d._id.toString(),
    title: d.title,
    area: areaOf(d),
    typeLabel: TEST_TYPE_LABELS[d.type],
    status: d.status,
    batches: d.batches.map((b) => labels.get(b.toString()) ?? "Batch removed"),
    isFree: d.isFree,
    questionCount: countQuestions(d),
    durationMin: d.durationMin,
    windowStart: d.windowStart?.toISOString() ?? null,
    windowEnd: d.windowEnd?.toISOString() ?? null,
    attempts: n.get(d._id.toString()) ?? 0,
    canManage: canManageTest(actor, d),
  }));
}

export type BuilderQuestion = { key: string; questionId: string; excerpt: string; subject: string; chapter: string; difficulty: string; version: number | null; problem: string | null };
export type StaffTestDetail = {
  id: string; area: TestArea; status: TestDoc["status"]; canManage: boolean; attempts: number; typeLabel: string; batchLabels: string[];
  form: {
    title: string; type: TestDoc["type"]; instructions: string; batches: string[]; isFree: boolean; durationMin: number; windowStart: string; windowEnd: string;
    maxAttempts: number; passingPercent: number | null; shuffleQuestions: boolean; shuffleOptions: boolean; skipOption: boolean; showAnswers: string;
  };
  answersReleasedAt: string | null; windowEndAt: string | null;
  sections: { key: string; name: string; marksPerQuestion: number; negativeMarks: number; blankMarks: number; targetQuestions: number | null; questions: BuilderQuestion[] }[];
  totals: { questions: number; maxScore: number };
};

export async function getTestForStaff(actor: Actor, id: string): Promise<StaffTestDetail | null> {
  if (!mongoose.isValidObjectId(id)) return null;
  await connectDB();
  const t = await Test.findById(id).lean<LeanTest>();
  if (!t || !canViewTest(actor, t, await batchScope(actor))) return null;
  // Drafts show the bank's current text; published tests show what students see (the snapshot).
  const live = await Question.find({ _id: { $in: existingIds(t) } }, { text: 1, subject: 1, chapter: 1, difficulty: 1, isArchived: 1, version: 1 }).lean();
  const byId = new Map(live.map((q) => [q._id.toString(), q]));
  const subjectIds = new Set<string>();
  const chapterIds = new Set<string>();
  for (const s of t.sections) for (const item of s.questions) {
    const src = item.snapshot ?? byId.get(item.questionId.toString());
    if (src?.subject) subjectIds.add(src.subject.toString());
    if (src?.chapter) chapterIds.add(src.chapter.toString());
  }
  const [subjects, chapters, labels, attempts] = await Promise.all([
    Subject.find({ _id: { $in: [...subjectIds] } }, { name: 1 }).lean(),
    Chapter.find({ _id: { $in: [...chapterIds] } }, { name: 1 }).lean(),
    batchLabels(t.batches),
    Attempt.countDocuments({ test: t._id }),
  ]);
  const sn = new Map(subjects.map((s) => [s._id.toString(), s.name]));
  const cn = new Map(chapters.map((c) => [c._id.toString(), c.name]));
  const excerpt = (s: string) => (s.length > 160 ? `${s.slice(0, 157).trimEnd()}…` : s);
  const sections = t.sections.map((s) => ({
    key: s.key,
    name: s.name,
    marksPerQuestion: s.marksPerQuestion,
    negativeMarks: s.negativeMarks,
    blankMarks: s.blankMarks ?? 0,
    targetQuestions: s.targetQuestions ?? null,
    questions: s.questions.map<BuilderQuestion>((item) => {
      const bank = byId.get(item.questionId.toString());
      const src = item.snapshot ?? bank;
      const problem = item.snapshot ? null : !bank ? "Deleted from the bank" : bank.isArchived ? "Archived in the bank" : null;
      return {
        key: item.key,
        questionId: item.questionId.toString(),
        excerpt: src ? excerpt(src.text) : "(question deleted)",
        subject: src ? (sn.get(src.subject.toString()) ?? "") : "",
        chapter: src?.chapter ? (cn.get(src.chapter.toString()) ?? "") : "",
        difficulty: src ? DIFFICULTY_LABELS[src.difficulty as keyof typeof DIFFICULTY_LABELS] : "",
        version: item.version ?? bank?.version ?? null,
        problem,
      };
    }),
  }));
  return {
    id: t._id.toString(),
    area: areaOf(t),
    status: t.status,
    canManage: canManageTest(actor, t),
    attempts,
    typeLabel: TEST_TYPE_LABELS[t.type],
    batchLabels: t.batches.map((b) => labels.get(b.toString()) ?? "Batch removed"),
    form: {
      title: t.title, type: t.type, instructions: t.instructions ?? "", batches: t.batches.map(String), isFree: t.isFree, durationMin: t.durationMin,
      windowStart: toDateTimeInput(t.windowStart), windowEnd: toDateTimeInput(t.windowEnd), maxAttempts: t.maxAttempts, passingPercent: t.passingPercent ?? null,
      shuffleQuestions: t.shuffleQuestions, shuffleOptions: t.shuffleOptions, skipOption: Boolean(t.skipOption), showAnswers: t.resultPolicy?.showAnswers ?? "immediate",
    },
    answersReleasedAt: t.resultPolicy?.answersReleasedAt?.toISOString() ?? null,
    windowEndAt: t.windowEnd?.toISOString() ?? null,
    sections,
    totals: { questions: countQuestions(t), maxScore: t.sections.reduce((m, s) => m + s.questions.length * s.marksPerQuestion, 0) },
  };
}

export type TestBatchOption = { value: string; label: string; hint?: string };

/** What the actor may give a test: course batches ("Course: Batch"), or test series by title, with the courses that include each. */
export async function testBatchOptions(actor: Actor, area: TestArea): Promise<TestBatchOption[]> {
  await connectDB();
  const scope = await batchScope(actor);
  const series = new Set((await seriesBatchIds()).map(String));
  const ids = (scope ?? (await Batch.find({}, { _id: 1 }).lean()).map((b) => b._id)).filter((b) => series.has(b.toString()) === (area === "series"));
  const [labels, hints] = await Promise.all([batchLabels(ids), area === "series" ? includedCourses(ids) : new Map<string, string>()]);
  return ids.map((b) => ({ value: b.toString(), label: labels.get(b.toString()) ?? "Batch", ...(hints.has(b.toString()) && { hint: hints.get(b.toString()) }) })).sort((a, b) => a.label.localeCompare(b.label));
}

/** "Also for PAU Course" for each series batch, so nobody ticks a course's batch as well. */
async function includedCourses(ids: Types.ObjectId[]): Promise<Map<string, string>> {
  const batches = await Batch.find({ _id: { $in: ids } }, { course: 1 }).lean();
  const series = await Course.find({ _id: { $in: batches.map((b) => b.course) } }, { includedIn: 1 }).lean();
  const titles = new Map((await Course.find({ _id: { $in: series.flatMap((s) => s.includedIn ?? []) } }, { title: 1 }).lean()).map((c) => [c._id.toString(), c.title]));
  return new Map(batches.map((b) => {
    const names = (series.find((s) => s._id.equals(b.course))?.includedIn ?? []).flatMap((c) => titles.get(c.toString()) ?? []);
    return [b._id.toString(), names.length ? `Also for students of ${names.join(" and ")}` : "Not included in any course yet"];
  }));
}
