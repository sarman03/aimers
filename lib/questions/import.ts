import mongoose, { type Types } from "mongoose";
import Papa from "papaparse";
import { readSheet } from "read-excel-file/node";
import type { Actor } from "@/lib/admin/actor";
import { writeAudit } from "@/lib/audit/write-audit";
import { unguardCell } from "@/lib/csv";
import { connectDB } from "@/lib/db/connect";
import { Chapter, ExamCategory, ImportBatch, Question, Subject, Topic } from "@/lib/db/models";
import { OPTION_LETTERS } from "./labels";
import { toDoc } from "./questions";
import { newOptionId, questionSchema, type QuestionInput } from "./schema";
import { inScope, subjectScope } from "./scope";

export const MAX_IMPORT_BYTES = 2 * 1024 * 1024;
export const MAX_IMPORT_ROWS = 1000;
export const PREVIEW_TTL_MS = 60 * 60 * 1000;

export const OPTION_COLUMNS = OPTION_LETTERS.map((l) => `option_${l.toLowerCase()}`);
export const IMPORT_COLUMNS = ["exam", "subject", "chapter", "topic", "difficulty", "question", ...OPTION_COLUMNS, "correct", "explanation", "marks", "negative_marks", "image_url"];
const REQUIRED = ["subject", "question", "option_a", "option_b", "correct"];

export class ImportError extends Error {}

/** One row of the file. `_line` is its row number in the sheet; `_dates` names cells Excel had turned into dates. */
export type RawRow = Record<string, string>;

/** "Option A", "option-a" and " OPTION_A " all become "option_a". */
const header = (h: string) => h.replace(/^﻿/, "").trim().toLowerCase().replace(/[\s-]+/g, "_");

const cellText = (v: unknown): string => {
  if (v == null) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return unguardCell(String(v)).trim();
};

/** An Excel date cell holds the time as it was typed, a few milliseconds off. Midnight means no time was typed. */
const dateTimeText = (d: Date) => {
  const s = new Date(Math.round(d.getTime() / 60_000) * 60_000).toISOString().slice(0, 16);
  return s.endsWith("T00:00") ? s.slice(0, 10) : s;
};

/** Reads a CSV or XLSX file into rows keyed by normalised column name. `dateTimes` are columns that hold a date and time. */
export async function parseQuestionFile(fileName: string, bytes: Uint8Array, opts: { required?: string[]; dateTimes?: string[]; /** What a row is, for messages. */ rowName?: string } = {}): Promise<RawRow[]> {
  const { required = REQUIRED, dateTimes = [], rowName = "questions" } = opts;
  if (bytes.byteLength === 0) throw new ImportError("The file is empty.");
  if (bytes.byteLength > MAX_IMPORT_BYTES) throw new ImportError("Files must be 2 MB or smaller. Split large question sets into several files.");
  const ext = fileName.toLowerCase().split(".").pop();
  let table: unknown[][];
  if (ext === "csv") {
    const text = new TextDecoder("utf-8").decode(bytes);
    const parsed = Papa.parse<string[]>(text, { skipEmptyLines: false });
    table = parsed.data;
  } else if (ext === "xlsx") {
    try {
      table = await readSheet(Buffer.from(bytes));
    } catch {
      throw new ImportError("This file couldn't be read as an Excel workbook. Save it as .xlsx or .csv and try again.");
    }
  } else {
    throw new ImportError("Upload a .csv or .xlsx file.");
  }
  const [head, ...body] = table;
  if (!head) throw new ImportError("The file is empty.");
  const cols = head.map((h) => header(cellText(h)));
  const missing = required.filter((c) => !cols.includes(c));
  if (missing.length) throw new ImportError(`The first row must name the columns. Missing: ${missing.join(", ")}. Download the template to see the format.`);
  const rows = body
    .map((r, n) => {
      const row: RawRow = Object.fromEntries(cols.map((c, i) => [c, r[i] instanceof Date && dateTimes.includes(c) ? dateTimeText(r[i]) : cellText(r[i])]));
      if (!Object.values(row).some(Boolean)) return null;
      const dates = cols.filter((c, i) => r[i] instanceof Date && !dateTimes.includes(c));
      return { ...row, _line: String(n + 2), _dates: dates.join(",") }; // row 1 holds the column names
    })
    .filter((r) => r !== null);
  if (rows.length === 0) throw new ImportError(`The file has column names but no ${rowName}.`);
  if (rows.length > MAX_IMPORT_ROWS) throw new ImportError(`A file can hold up to ${MAX_IMPORT_ROWS} ${rowName}; this one has ${rows.length}. Split it into smaller files.`);
  return rows;
}

/** A checked row, ready to save. New chapters and topics are named here and created on import. */
export type ResolvedRow = { line: number; input: QuestionInput; newChapter: string | null; newTopic: string | null };
export type PreviewRow = {
  line: number; ok: boolean; errors: string[]; question: string; subject: string; chapter: string; topic: string;
  difficulty: string; options: number; correct: string; creates: string[];
};

const key = (s: string) => s.trim().toLowerCase();

/** Checks every row against the bank's exams, subjects, chapters and topics, and the user's subjects. */
export async function validateImport(actor: Actor, raw: RawRow[], opts: { createMissing: boolean }): Promise<{ preview: PreviewRow[]; valid: ResolvedRow[] }> {
  await connectDB();
  const scope = await subjectScope(actor);
  const [exams, subjects] = await Promise.all([ExamCategory.find({}, { name: 1, shortName: 1, slug: 1 }).lean(), Subject.find({}, { name: 1 }).lean()]);
  const examByKey = new Map<string, Types.ObjectId>();
  for (const e of exams) for (const k of [e.name, e.shortName, e.slug, e.slug?.replaceAll("-", " ")]) if (k) examByKey.set(key(k), e._id);
  const subjectByKey = new Map(subjects.map((s) => [key(s.name), s]));
  const chapters = await Chapter.find({ subject: { $in: subjects.map((s) => s._id) } }, { name: 1, subject: 1 }).lean();
  const chapterByKey = new Map(chapters.map((c) => [`${c.subject}|${key(c.name)}`, c]));
  const topics = await Topic.find({ chapter: { $in: chapters.map((c) => c._id) } }, { name: 1, chapter: 1 }).lean();
  const topicByKey = new Map(topics.map((t) => [`${t.chapter}|${key(t.name)}`, t]));

  const preview: PreviewRow[] = [];
  const valid: ResolvedRow[] = [];
  raw.forEach((r, i) => {
    const line = Number(r._line) || i + 2;
    const errors: string[] = [];
    // Excel turns an answer such as 1/2 into a date. Saving that would put a wrong option in front of students.
    for (const c of (r._dates ?? "").split(",").filter(Boolean)) errors.push(`Excel changed ${c} into a date. Format that cell as Text and type it again.`);
    const creates: string[] = [];
    let examCategoryId: string | null = null;
    if (r.exam) {
      const e = examByKey.get(key(r.exam));
      if (e) examCategoryId = e.toString();
      else errors.push(`Exam "${r.exam}" doesn't exist. Use its short name, such as ${exams[0]?.shortName ?? "PAU CET"}.`);
    }
    const subject = r.subject ? subjectByKey.get(key(r.subject)) : undefined;
    if (!r.subject) errors.push("Subject is missing.");
    else if (!subject) errors.push(`Subject "${r.subject}" doesn't exist. Add it under Subjects first.`);
    else if (!inScope(scope, subject._id)) errors.push(`You don't teach ${subject.name}.`);

    let chapterId: string | null = null;
    let newChapter: string | null = null;
    let topicId: string | null = null;
    let newTopic: string | null = null;
    if (subject && r.chapter) {
      const c = chapterByKey.get(`${subject._id}|${key(r.chapter)}`);
      if (c) chapterId = c._id.toString();
      else if (opts.createMissing) { newChapter = r.chapter.trim(); creates.push(`chapter "${newChapter}"`); }
      else errors.push(`Chapter "${r.chapter}" isn't in ${subject.name}. Fix the name, or tick "Create missing chapters and topics".`);
    }
    if (r.topic) {
      if (!r.chapter) errors.push("A topic needs its chapter.");
      else if (chapterId) {
        const t = topicByKey.get(`${chapterId}|${key(r.topic)}`);
        if (t) topicId = t._id.toString();
        else if (opts.createMissing) { newTopic = r.topic.trim(); creates.push(`topic "${newTopic}"`); }
        else errors.push(`Topic "${r.topic}" isn't in ${r.chapter}. Fix the name, or tick "Create missing chapters and topics".`);
      } else if (newChapter) { newTopic = r.topic.trim(); creates.push(`topic "${newTopic}"`); }
    }

    // Options must be filled in order: A, B, C…
    const texts = OPTION_COLUMNS.map((c) => r[c] ?? "");
    const last = texts.reduce((acc, t, idx) => (t ? idx : acc), -1);
    if (texts.slice(0, last + 1).some((t) => !t)) errors.push("Fill the options in order (A, B, C…) without gaps.");
    const options = texts.slice(0, last + 1).map((text) => ({ id: newOptionId(), text, image: null }));
    const letter = (r.correct ?? "").trim().toUpperCase().replace(/^OPTION\s*/, "");
    const correctIdx = OPTION_LETTERS.indexOf(letter as (typeof OPTION_LETTERS)[number]);
    if (!r.correct) errors.push("Correct answer is missing. Use a letter, A to F.");
    else if (correctIdx < 0) errors.push(`Correct answer "${r.correct}" isn't a letter from A to F.`);
    else if (correctIdx >= options.length) errors.push(`Correct answer is ${letter}, but there is no option ${letter}.`);

    const difficulty = r.difficulty ? key(r.difficulty) : "medium";
    const candidate = {
      text: r.question ?? "",
      image: r.image_url ?? "",
      options,
      correctOptionId: correctIdx >= 0 && options[correctIdx] ? options[correctIdx].id : "",
      explanation: r.explanation ?? "",
      examCategoryId,
      subjectId: subject?._id.toString() ?? "",
      chapterId,
      topicId,
      difficulty,
      defaultMarks: r.marks ?? "",
      defaultNegative: r.negative_marks ?? "",
    };
    const parsed = questionSchema.safeParse(candidate);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = String(issue.path[0] ?? "");
        // These are already explained above in friendlier words.
        if (["subjectId", "correctOptionId"].includes(field)) continue;
        if (field === "difficulty") { errors.push(`Difficulty "${r.difficulty}" must be easy, medium or hard.`); continue; }
        if (field === "image") { errors.push("image_url must be an https:// link."); continue; }
        errors.push(issue.message);
      }
    }
    const ok = errors.length === 0 && parsed.success;
    preview.push({
      line, ok, errors: [...new Set(errors)], creates,
      question: (r.question ?? "").slice(0, 140),
      subject: subject?.name ?? r.subject ?? "",
      chapter: r.chapter ?? "",
      topic: r.topic ?? "",
      difficulty: difficulty,
      options: options.length,
      correct: letter,
    });
    if (ok && parsed.success) valid.push({ line, input: parsed.data, newChapter, newTopic });
  });
  return { preview, valid };
}

export type ImportPreview = { batchId: string | null; fileName: string; preview: PreviewRow[]; validCount: number; errorCount: number; createMissing: boolean };

/** Parses and checks an upload, and keeps the valid rows for an hour so "Import" saves exactly what was previewed. */
export async function previewImport(actor: Actor, fileName: string, bytes: Uint8Array, createMissing: boolean): Promise<ImportPreview> {
  const raw = await parseQuestionFile(fileName, bytes);
  const { preview, valid } = await validateImport(actor, raw, { createMissing });
  let batchId: string | null = null;
  if (valid.length) {
    const b = await ImportBatch.create({
      user: new mongoose.Types.ObjectId(actor.id), fileName, rows: valid, skipped: preview.length - valid.length, createMissing,
      expiresAt: new Date(Date.now() + PREVIEW_TTL_MS),
    });
    batchId = b._id.toString();
  }
  return { batchId, fileName, preview, validCount: valid.length, errorCount: preview.length - valid.length, createMissing };
}

async function findOrCreate<T extends { _id: Types.ObjectId }>(
  model: typeof Chapter | typeof Topic, parentField: "subject" | "chapter", parent: string, name: string, created: { n: number },
): Promise<string> {
  const re = new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
  const found = await (model as typeof Chapter).findOne({ [parentField]: parent, name: re }, { _id: 1 }).lean<T>();
  if (found) return found._id.toString();
  try {
    const doc = await (model as typeof Chapter).create({ [parentField]: parent, name });
    created.n++;
    return doc._id.toString();
  } catch (err) {
    // Someone created it a moment ago.
    const again = await (model as typeof Chapter).findOne({ [parentField]: parent, name: re }, { _id: 1 }).lean<T>();
    if (again) return again._id.toString();
    throw err;
  }
}

/** What a kept preview was checked as. One kind is never taken as another. */
const PREVIEW_KIND = { questions: { test: null, plan: { $ne: true } }, test: { test: { $ne: null } }, plan: { plan: true } };

/** Takes a preview, once. */
export async function claimPreview(actor: Actor, batchId: string, kind: keyof typeof PREVIEW_KIND) {
  await connectDB();
  if (!mongoose.isValidObjectId(batchId)) throw new ImportError("This preview has expired. Upload the file again.");
  const batch = await ImportBatch.findOneAndUpdate(
    { _id: batchId, user: actor.id, usedAt: null, expiresAt: { $gt: new Date() }, ...PREVIEW_KIND[kind] },
    { $set: { usedAt: new Date() } },
  ).lean();
  if (!batch) throw new ImportError("This preview has expired or was already imported. Upload the file again.");
  return batch;
}

/** Checked rows as documents ready to insert, in the same order. Missing chapters and topics are created here. */
export async function questionDocs(actor: Actor, rows: ResolvedRow[]) {
  const chapters = { n: 0 };
  const topics = { n: 0 };
  const docs = [];
  for (const row of rows) {
    const input = { ...row.input };
    if (row.newChapter) input.chapterId = await findOrCreate(Chapter, "subject", input.subjectId, row.newChapter, chapters);
    if (row.newTopic && input.chapterId) input.topicId = await findOrCreate(Topic, "chapter", input.chapterId, row.newTopic, topics);
    docs.push({ _id: new mongoose.Types.ObjectId(), ...toDoc(input), createdBy: new mongoose.Types.ObjectId(actor.id) });
  }
  return { docs, chapters: chapters.n, topics: topics.n };
}

/** Saves a previewed import once. Missing chapters and topics are created first, if the importer asked for that. */
export async function commitImport(actor: Actor, batchId: string): Promise<{ imported: number; skipped: number; chapters: number; topics: number }> {
  const batch = await claimPreview(actor, batchId, "questions");
  const scope = await subjectScope(actor);
  const { docs, chapters, topics } = await questionDocs(actor, (batch.rows as ResolvedRow[]).filter((r) => inScope(scope, r.input.subjectId)));
  if (docs.length) await Question.insertMany(docs);
  await writeAudit({
    actorId: actor.id, actorRole: actor.role, action: "question.imported", targetType: "import", targetId: batchId,
    meta: { fileName: batch.fileName, imported: docs.length, skipped: batch.skipped, chaptersCreated: chapters, topicsCreated: topics },
  });
  return { imported: docs.length, skipped: batch.skipped ?? 0, chapters, topics };
}
