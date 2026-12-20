import mongoose, { type Types } from "mongoose";
import type { Actor } from "@/lib/admin/actor";
import { istDate } from "@/lib/admin/dates";
import { AdminRuleError, FieldError, NotFoundError } from "@/lib/admin/errors";
import { writeAudit } from "@/lib/audit/write-audit";
import { connectDB } from "@/lib/db/connect";
import { Chapter, DIFFICULTIES, ExamCategory, Question, QuestionHistory, Subject, Topic, type QuestionDoc } from "@/lib/db/models";
import { DIFFICULTY_LABELS } from "./labels";
import type { QuestionInput } from "./schema";
import { inScope, subjectScope } from "./scope";

const PAGE_SIZE = 25;
const oid = (id: string | Types.ObjectId) => new mongoose.Types.ObjectId(id.toString());
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
type LeanQuestion = QuestionDoc & { _id: Types.ObjectId; createdAt: Date; updatedAt: Date };

/** The fields a new version replaces; also what a history snapshot holds. */
const CONTENT_FIELDS = ["text", "image", "options", "correctOptionId", "explanation", "examCategory", "subject", "chapter", "topic", "difficulty", "defaultMarks", "defaultNegative"] as const;

export function toDoc(input: QuestionInput) {
  return {
    text: input.text,
    image: input.image,
    options: input.options.map((o) => ({ id: o.id, text: o.text, image: o.image })),
    correctOptionId: input.correctOptionId,
    explanation: input.explanation,
    examCategory: input.examCategoryId ? oid(input.examCategoryId) : null,
    subject: oid(input.subjectId),
    chapter: input.chapterId ? oid(input.chapterId) : null,
    topic: input.topicId ? oid(input.topicId) : null,
    difficulty: input.difficulty,
    defaultMarks: input.defaultMarks,
    defaultNegative: input.defaultNegative,
  };
}

function contentOf(q: Record<string, unknown>) {
  return Object.fromEntries(CONTENT_FIELDS.map((k) => [k, q[k] ?? null]));
}
const same = (a: Record<string, unknown>, b: Record<string, unknown>) => JSON.stringify(contentOf(a)) === JSON.stringify(contentOf(b));

export async function checkQuestionRefs(input: QuestionInput): Promise<void> {
  if (input.examCategoryId && !(await ExamCategory.exists({ _id: input.examCategoryId }))) throw new FieldError("examCategoryId", "This exam no longer exists");
  if (!(await Subject.exists({ _id: input.subjectId }))) throw new FieldError("subjectId", "This subject no longer exists");
  if (input.chapterId && !(await Chapter.exists({ _id: input.chapterId, subject: input.subjectId }))) throw new FieldError("chapterId", "Choose a chapter of this subject");
  if (input.topicId) {
    if (!input.chapterId) throw new FieldError("topicId", "Choose the chapter first");
    if (!(await Topic.exists({ _id: input.topicId, chapter: input.chapterId }))) throw new FieldError("topicId", "Choose a topic of this chapter");
  }
}

const audit = (actor: Actor, action: string, id: string, meta: Record<string, unknown> = {}) =>
  writeAudit({ actorId: actor.id, actorRole: actor.role, action: `question.${action}`, targetType: "question", targetId: id, meta });

export async function createQuestion(input: QuestionInput, actor: Actor): Promise<string> {
  await connectDB();
  if (!inScope(await subjectScope(actor), input.subjectId)) throw new FieldError("subjectId", "You can only add questions to subjects you teach");
  await checkQuestionRefs(input);
  const doc = await Question.create({ ...toDoc(input), createdBy: oid(actor.id) });
  await audit(actor, "created", doc._id.toString());
  return doc._id.toString();
}

/** Saves several questions with the same subject and settings: all of them, or none if a check fails. Returns their ids. */
export async function createQuestions(inputs: QuestionInput[], actor: Actor): Promise<string[]> {
  if (inputs.length === 0) return [];
  await connectDB();
  const scope = await subjectScope(actor);
  for (const input of inputs) if (!inScope(scope, input.subjectId)) throw new FieldError("subjectId", "You can only add questions to subjects you teach");
  // Subject, exam, chapter and topic are shared, so checking one question checks them all.
  const shared = new Set(inputs.map((i) => JSON.stringify([i.subjectId, i.examCategoryId, i.chapterId, i.topicId])));
  for (const key of shared) await checkQuestionRefs(inputs.find((i) => JSON.stringify([i.subjectId, i.examCategoryId, i.chapterId, i.topicId]) === key)!);
  const docs = await Question.insertMany(inputs.map((input) => ({ ...toDoc(input), createdBy: oid(actor.id) })));
  const ids = docs.map((d) => d._id.toString());
  await Promise.all(ids.map((id) => audit(actor, "created", id)));
  return ids;
}

/**
 * Saves an edit. A real change keeps the old content in QuestionHistory and bumps the version; saving without changes
 * does nothing. Two people saving at once can't silently overwrite each other: the second is told to reload.
 */
export async function updateQuestion(id: string, input: QuestionInput, actor: Actor): Promise<{ version: number; changed: boolean }> {
  await connectDB();
  if (!mongoose.isValidObjectId(id)) throw new NotFoundError("This question");
  const before = await Question.findById(id).lean<LeanQuestion>();
  if (!before) throw new NotFoundError("This question");
  const scope = await subjectScope(actor);
  if (!inScope(scope, before.subject)) throw new AdminRuleError("You can only edit questions in subjects you teach.");
  if (!inScope(scope, input.subjectId)) throw new FieldError("subjectId", "You can only move questions to subjects you teach");
  await checkQuestionRefs(input);
  const next = toDoc(input);
  if (same(before as unknown as Record<string, unknown>, next)) return { version: before.version, changed: false };

  const res = await Question.updateOne(
    { _id: id, version: before.version },
    { $set: { ...next, updatedBy: oid(actor.id) }, $inc: { version: 1 } },
  );
  if (res.matchedCount === 0) throw new AdminRuleError("Someone else saved this question a moment ago. Reload the page to see their version.");
  await QuestionHistory.create({ question: before._id, version: before.version, snapshot: contentOf(before as unknown as Record<string, unknown>), editedBy: oid(actor.id) });
  await audit(actor, "updated", id, { version: before.version + 1 });
  return { version: before.version + 1, changed: true };
}

/** True once any test (step 8) includes the question. Tests keep their own copy, but its history must stay intact. */
export async function isQuestionUsed(id: string | Types.ObjectId): Promise<boolean> {
  const tests = mongoose.connection.db!.collection("tests");
  return (await tests.countDocuments({ "sections.questions.questionId": oid(id) }, { limit: 1 })) > 0;
}

async function ownQuestion(actor: Actor, id: string) {
  if (!mongoose.isValidObjectId(id)) throw new NotFoundError("This question");
  const q = await Question.findById(id, { createdBy: 1, subject: 1, isArchived: 1 }).lean();
  if (!q) throw new NotFoundError("This question");
  if (actor.role !== "admin" && q.createdBy.toString() !== actor.id) throw new AdminRuleError("You can only archive or delete questions you wrote.");
  return q;
}

export async function setQuestionArchived(id: string, archived: boolean, actor: Actor): Promise<void> {
  await connectDB();
  await ownQuestion(actor, id);
  await Question.updateOne({ _id: id }, { $set: { isArchived: archived } });
  await audit(actor, archived ? "archived" : "restored", id);
}

/** Deletes the question and its history, unless a test uses it: then it is archived instead. */
export async function deleteQuestion(id: string, actor: Actor): Promise<"deleted" | "archived"> {
  await connectDB();
  await ownQuestion(actor, id);
  if (await isQuestionUsed(id)) {
    await Question.updateOne({ _id: id }, { $set: { isArchived: true } });
    await audit(actor, "archived", id, { reason: "used in a test" });
    return "archived";
  }
  await Question.deleteOne({ _id: id });
  await QuestionHistory.deleteMany({ question: id });
  await audit(actor, "deleted", id);
  return "deleted";
}

export type QuestionFilters = {
  q?: string; exam?: string; subject?: string; chapter?: string; topic?: string; difficulty?: string;
  author?: string; from?: string; archived?: boolean; page?: number;
};

/** The Mongo filter for a list or export: the teacher's subjects, then whatever the filters ask for. */
export async function questionFilter(actor: Actor, f: QuestionFilters): Promise<Record<string, unknown>> {
  const scope = await subjectScope(actor);
  const and: Record<string, unknown>[] = [{ isArchived: f.archived === true }];
  if (scope) and.push({ subject: { $in: scope } });
  const id = (v?: string) => (v && mongoose.isValidObjectId(v) ? oid(v) : null);
  if (id(f.exam)) and.push({ examCategory: id(f.exam) });
  if (id(f.subject)) and.push({ subject: id(f.subject) });
  if (id(f.chapter)) and.push({ chapter: id(f.chapter) });
  if (id(f.topic)) and.push({ topic: id(f.topic) });
  if (id(f.author)) and.push({ createdBy: id(f.author) });
  if (f.difficulty && (DIFFICULTIES as readonly string[]).includes(f.difficulty)) and.push({ difficulty: f.difficulty });
  if (f.from && /^\d{4}-\d{2}-\d{2}$/.test(f.from)) and.push({ createdAt: { $gte: istDate(f.from) } });
  if (f.q?.trim()) {
    const re = { $regex: escapeRe(f.q.trim().slice(0, 100)), $options: "i" };
    and.push({ $or: [{ text: re }, { "options.text": re }, { explanation: re }] });
  }
  return { $and: and };
}

export async function userNames(ids: Types.ObjectId[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const users = await mongoose.connection.db!.collection("users").find({ _id: { $in: ids } }, { projection: { name: 1, email: 1 } }).toArray();
  return new Map(users.map((u) => [u._id.toString(), (u.name as string) || (u.email as string) || "Unknown"]));
}

async function names(docs: LeanQuestion[]) {
  const [exams, subjects, chapters, topics, authors] = await Promise.all([
    ExamCategory.find({ _id: { $in: docs.map((d) => d.examCategory).filter(Boolean) } }, { shortName: 1 }).lean(),
    Subject.find({ _id: { $in: docs.map((d) => d.subject) } }, { name: 1 }).lean(),
    Chapter.find({ _id: { $in: docs.map((d) => d.chapter).filter(Boolean) } }, { name: 1 }).lean(),
    Topic.find({ _id: { $in: docs.map((d) => d.topic).filter(Boolean) } }, { name: 1 }).lean(),
    userNames(docs.map((d) => d.createdBy)),
  ]);
  const map = <T extends { _id: Types.ObjectId }>(list: T[], f: (x: T) => string) => new Map(list.map((x) => [x._id.toString(), f(x)]));
  return {
    exam: map(exams, (x) => x.shortName),
    subject: map(subjects, (x) => x.name),
    chapter: map(chapters, (x) => x.name),
    topic: map(topics, (x) => x.name),
    author: authors,
  };
}

export type QuestionRow = {
  id: string; excerpt: string; hasImages: boolean; exam: string; subject: string; chapter: string; topic: string;
  difficulty: QuestionDoc["difficulty"]; difficultyLabel: string; version: number; author: string; createdAt: string;
  isArchived: boolean; canEdit: boolean; canDelete: boolean;
};

export async function listQuestions(actor: Actor, f: QuestionFilters = {}) {
  await connectDB();
  const page = Math.max(1, Math.floor(f.page ?? 1) || 1);
  const filter = await questionFilter(actor, f);
  const [docs, total] = await Promise.all([
    Question.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).lean<LeanQuestion[]>(),
    Question.countDocuments(filter),
  ]);
  const n = await names(docs);
  const rows: QuestionRow[] = docs.map((d) => ({
    id: d._id.toString(),
    excerpt: d.text.length > 180 ? `${d.text.slice(0, 177).trimEnd()}…` : d.text,
    hasImages: Boolean(d.image || d.options.some((o) => o.image)),
    exam: d.examCategory ? (n.exam.get(d.examCategory.toString()) ?? "") : "",
    subject: n.subject.get(d.subject.toString()) ?? "Subject removed",
    chapter: d.chapter ? (n.chapter.get(d.chapter.toString()) ?? "") : "",
    topic: d.topic ? (n.topic.get(d.topic.toString()) ?? "") : "",
    difficulty: d.difficulty,
    difficultyLabel: DIFFICULTY_LABELS[d.difficulty],
    version: d.version,
    author: n.author.get(d.createdBy.toString()) ?? "Unknown",
    createdAt: d.createdAt.toISOString(),
    isArchived: d.isArchived,
    canEdit: true, // the list is already limited to subjects the user may edit
    canDelete: actor.role === "admin" || d.createdBy.toString() === actor.id,
  }));
  return { rows, total, pageSize: PAGE_SIZE };
}

export type QuestionDetail = {
  id: string; text: string; image: string | null; options: { id: string; text: string; image: string | null }[]; correctOptionId: string;
  explanation: string; examCategoryId: string; subjectId: string; chapterId: string; topicId: string;
  difficulty: QuestionDoc["difficulty"]; defaultMarks: number; defaultNegative: number; version: number;
  author: string; createdAt: string; updatedAt: string; isArchived: boolean; canDelete: boolean;
  labels: { exam: string; subject: string; chapter: string; topic: string };
};

export async function getQuestion(actor: Actor, id: string): Promise<QuestionDetail | null> {
  if (!mongoose.isValidObjectId(id)) return null;
  await connectDB();
  const d = await Question.findById(id).lean<LeanQuestion>();
  if (!d || !inScope(await subjectScope(actor), d.subject)) return null;
  const n = await names([d]);
  const s = (v: Types.ObjectId | null | undefined) => v?.toString() ?? "";
  return {
    id: d._id.toString(),
    text: d.text,
    image: d.image ?? null,
    options: d.options.map((o) => ({ id: o.id, text: o.text ?? "", image: o.image ?? null })),
    correctOptionId: d.correctOptionId,
    explanation: d.explanation ?? "",
    examCategoryId: s(d.examCategory),
    subjectId: s(d.subject),
    chapterId: s(d.chapter),
    topicId: s(d.topic),
    difficulty: d.difficulty,
    defaultMarks: d.defaultMarks,
    defaultNegative: d.defaultNegative,
    version: d.version,
    author: n.author.get(d.createdBy.toString()) ?? "Unknown",
    createdAt: d.createdAt.toISOString(),
    updatedAt: d.updatedAt.toISOString(),
    isArchived: d.isArchived,
    canDelete: actor.role === "admin" || d.createdBy.toString() === actor.id,
    labels: {
      exam: d.examCategory ? (n.exam.get(d.examCategory.toString()) ?? "") : "",
      subject: n.subject.get(d.subject.toString()) ?? "",
      chapter: d.chapter ? (n.chapter.get(d.chapter.toString()) ?? "") : "",
      topic: d.topic ? (n.topic.get(d.topic.toString()) ?? "") : "",
    },
  };
}

export type HistoryEntry = { version: number; editedBy: string; at: string; text: string; correct: string; options: { text: string; image: string | null; correct: boolean }[] };

/** Earlier versions, newest first. `at` is when that version was replaced. */
export async function questionHistory(id: string): Promise<HistoryEntry[]> {
  await connectDB();
  const rows = await QuestionHistory.find({ question: id }).sort({ version: -1 }).limit(50).lean();
  const who = await userNames(rows.map((r) => r.editedBy).filter((x): x is Types.ObjectId => Boolean(x)));
  return rows.map((r) => {
    const snap = r.snapshot as { text: string; options: { id: string; text: string; image: string | null }[]; correctOptionId: string };
    return {
      version: r.version,
      editedBy: r.editedBy ? (who.get(r.editedBy.toString()) ?? "Unknown") : "Unknown",
      at: (r as { createdAt: Date }).createdAt.toISOString(),
      text: snap.text,
      correct: snap.correctOptionId,
      options: snap.options.map((o) => ({ text: o.text, image: o.image, correct: o.id === snap.correctOptionId })),
    };
  });
}

/** Choices for the question form and filters. Teachers get only their subjects; admins also get the author list. */
export async function questionFormOptions(actor: Actor) {
  await connectDB();
  const scope = await subjectScope(actor);
  const subjects = await Subject.find(scope ? { _id: { $in: scope } } : {}, { name: 1 }).sort({ name: 1 }).lean();
  const subjectIds = subjects.map((s) => s._id);
  const [exams, chapters] = await Promise.all([
    ExamCategory.find({}, { shortName: 1 }).sort({ order: 1, shortName: 1 }).lean(),
    Chapter.find({ subject: { $in: subjectIds } }, { name: 1, subject: 1 }).sort({ order: 1, name: 1 }).lean(),
  ]);
  const topics = await Topic.find({ chapter: { $in: chapters.map((c) => c._id) } }, { name: 1, chapter: 1 }).sort({ order: 1, name: 1 }).lean();
  let authors: { value: string; label: string }[] = [];
  if (actor.role === "admin") {
    const ids: Types.ObjectId[] = await Question.distinct("createdBy");
    const n = await userNames(ids);
    authors = ids.map((i) => ({ value: i.toString(), label: n.get(i.toString()) ?? "Unknown" })).sort((a, b) => a.label.localeCompare(b.label));
  }
  return {
    exams: exams.map((e) => ({ value: e._id.toString(), label: e.shortName })),
    subjects: subjects.map((s) => ({ value: s._id.toString(), label: s.name })),
    chapters: chapters.map((c) => ({ value: c._id.toString(), label: c.name, parent: c.subject.toString() })),
    topics: topics.map((t) => ({ value: t._id.toString(), label: t.name, parent: t.chapter.toString() })),
    authors,
  };
}
export type QuestionFormOptions = Awaited<ReturnType<typeof questionFormOptions>>;
