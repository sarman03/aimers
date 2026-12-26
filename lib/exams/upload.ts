import mongoose from "mongoose";
import type { Actor } from "@/lib/admin/actor";
import { istDateTime } from "@/lib/admin/dates";
import { AdminRuleError, FieldError, NotFoundError } from "@/lib/admin/errors";
import { ImportBatch, Question } from "@/lib/db/models";
import {
  IMPORT_COLUMNS, ImportError, OPTION_COLUMNS, PREVIEW_TTL_MS, claimPreview, parseQuestionFile, questionDocs, validateImport,
  type PreviewRow, type RawRow, type ResolvedRow,
} from "@/lib/questions/import";
import { inScope, subjectScope } from "@/lib/questions/scope";
import { makePlannedTest, plannedTest, plannedType, type PlanRow } from "@/lib/plan/plan";
import type { TestArea } from "./area";
import { createTest, testBatchOptions } from "./builder";
import { TEST_TYPE_LABELS } from "./labels";
import { MAX_QUESTIONS, MAX_SECTIONS, sectionSchema, testDetailsSchema, type SectionInput, type TestDetailsInput } from "./schema";
import { SKIP_NEEDS_OPTIONS } from "./skip";
import { TEST_COLUMNS, readDateTime, readShowAnswers, readTestType, readYesNo, type TestColumn } from "./upload-fields";

/*
 * One file makes one test: each row is a question, and the test's own columns are filled in the first
 * row. The questions go through the same checks as a question import and are added to the question bank as well.
 */

export const UPLOAD_COLUMNS = [...TEST_COLUMNS, "section", ...IMPORT_COLUMNS, "blank_marks"];
const REQUIRED = ["test_title", "duration_minutes", "subject", "question", "option_a", "option_b", "correct"];

type Section = SectionInput & { lines: number[] };
type StoredTest = { details: TestDetailsInput; sections: Section[]; /** The planned test this becomes. */ planId?: string };

export type TestUploadPreview = {
  /** Set only when nothing is wrong: a test is made from the whole file or not at all. */
  batchId: string | null;
  fileName: string;
  createMissing: boolean;
  problems: string[];
  /** Columns in the file that aren't in the template. Usually a misspelt name, so staff are told. */
  ignored: string[];
  details: TestDetailsInput | null;
  /** Names of the test series or course batches that get it. */
  givenTo: string[];
  sections: (SectionInput & { questions: number })[];
  rows: PreviewRow[];
};

/** Which column holds each field of the test details, for error messages. */
const COLUMN_OF: Record<string, TestColumn> = {
  title: "test_title", batches: "test_series", type: "test_type", durationMin: "duration_minutes", windowStart: "opens_at", windowEnd: "closes_at",
  maxAttempts: "attempts", passingPercent: "pass_mark", isFree: "free", showAnswers: "show_answers", instructions: "instructions",
};

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Reads the test's own columns. A value may be repeated on later rows, but can't change: one file makes one test. */
async function readDetails(actor: Actor, rows: RawRow[], plan: PlanRow | null): Promise<{ details: TestDetailsInput | null; givenTo: string[]; problems: string[] }> {
  const problems: string[] = [];
  const cell = {} as Record<TestColumn, string>;
  for (const c of TEST_COLUMNS) {
    const first = rows.find((r) => r[c]);
    cell[c] = first?.[c] ?? "";
    const other = first && rows.find((r) => r[c] && !same(r[c], first[c]));
    if (other) problems.push(`${c}: row ${other._line} differs from row ${first._line}. One file makes one test.`);
  }

  // The plan already knows these, so a file made from it may leave them blank.
  if (plan) {
    cell.test_title ||= plan.title;
    cell.test_series ||= plan.batches.map((b) => b.label).join(";");
    cell.test_type ||= TEST_TYPE_LABELS[plannedType(plan)];
  }

  // The column takes test series or course batches; which of them it names decides who the test is for.
  const [series, courses] = await Promise.all([testBatchOptions(actor, "series"), testBatchOptions(actor, "course")]);
  const options = [...series.map((o) => ({ ...o, area: "series" as const })), ...courses.map((o) => ({ ...o, area: "course" as const }))];
  const chosen: typeof options = [];
  for (const name of cell.test_series.split(/[;\n]/).map((s) => s.trim()).filter(Boolean)) {
    const found = options.find((o) => same(o.label, name));
    if (!found) problems.push(`test_series: "${name}" isn't one of your test series or batches. ${options.length ? `Use: ${options.map((o) => o.label).join("; ")}.` : "You have none yet."}`);
    else if (!chosen.includes(found)) chosen.push(found);
  }
  const area: TestArea = chosen[0]?.area ?? "series";
  if (chosen.some((o) => o.area !== area)) problems.push("test_series: write test series or course batches, not both. A test for a series already reaches the courses that include it.");

  const read = <T>(c: TestColumn, fallback: T, f: (v: string) => T | null, hint: string): T => {
    if (!cell[c]) return fallback;
    const v = f(cell[c]);
    if (v === null) problems.push(`${c}: "${cell[c]}" isn't valid. ${hint}`);
    return v ?? fallback;
  };
  const yesNo = (c: TestColumn, fallback: boolean) => read(c, fallback, readYesNo, "Use yes or no.");
  const when = (c: TestColumn) => {
    const v = read<string>(c, "", readDateTime, "Use a date and time such as 10/01/2027 10:00 AM (day first).");
    if (v !== "date-only") return v;
    problems.push(`${c}: add the time as well, such as 10/01/2027 10:00 AM.`);
    return "";
  };
  const candidate = {
    title: cell.test_title,
    area,
    type: read("test_type", "mock", readTestType, "See the choices in the template."),
    instructions: cell.instructions,
    batches: chosen.map((o) => o.value),
    isFree: yesNo("free", false),
    durationMin: cell.duration_minutes,
    windowStart: when("opens_at"),
    windowEnd: when("closes_at"),
    maxAttempts: cell.attempts,
    passingPercent: cell.pass_mark.replace(/\s*%$/, ""),
    shuffleQuestions: yesNo("shuffle_questions", true),
    shuffleOptions: yesNo("shuffle_options", false),
    skipOption: yesNo("skip_option", false),
    showAnswers: read("show_answers", "immediate", readShowAnswers, "See the choices in the template."),
  };
  const parsed = testDetailsSchema.safeParse(candidate);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const column = COLUMN_OF[String(issue.path[0])] ?? "test";
      // A column already explained above needs no second message.
      if (problems.some((p) => p.startsWith(`${column}:`))) continue;
      const number = issue.code === "invalid_type" && cell[column as TestColumn];
      problems.push(`${column}: ${number ? `"${number}" isn't a number` : issue.message}.`);
    }
  } else if (parsed.data.windowEnd && istDateTime(parsed.data.windowEnd) <= new Date()) {
    problems.push("closes_at: this time has already passed.");
  }
  return { details: parsed.success ? parsed.data : null, givenTo: chosen.map((o) => o.label), problems };
}

/**
 * Groups rows into sections. A blank section means "same as the row above". Marks belong to the section, so they are
 * filled once and may be repeated, but not changed. Returns the rows with their marks filled in.
 */
function readSections(rows: RawRow[]): { sections: Section[]; rows: RawRow[]; problems: string[] } {
  const problems: string[] = [];
  const groups: { name: string; rows: RawRow[] }[] = [];
  let current = "Section 1";
  for (const r of rows) {
    if (r.section) current = r.section;
    const g = groups.find((x) => same(x.name, current));
    if (g) g.rows.push(r);
    else groups.push({ name: current, rows: [r] });
  }
  if (groups.length > MAX_SECTIONS) problems.push(`section: a test can have at most ${MAX_SECTIONS} sections; this file has ${groups.length}.`);
  const filled = new Map<RawRow, RawRow>();
  const sections = groups.map((g) => {
    const mark = (c: "marks" | "negative_marks" | "blank_marks", fallback: string) => {
      const first = g.rows.find((r) => r[c]);
      const other = first && g.rows.find((r) => r[c] && !same(r[c], first[c]) && Number(r[c]) !== Number(first[c]));
      if (other) problems.push(`${c}: row ${other._line} differs from row ${first._line}. All questions in "${g.name}" need the same marks. Use another section for different marks.`);
      return first?.[c] ?? fallback;
    };
    const marks = mark("marks", "1");
    const negative = mark("negative_marks", "0");
    const blank = mark("blank_marks", "0");
    for (const r of g.rows) filled.set(r, { ...r, marks, negative_marks: negative });
    const parsed = sectionSchema.safeParse({ name: g.name, marksPerQuestion: marks, negativeMarks: negative, blankMarks: blank });
    if (!parsed.success) for (const i of parsed.error.issues) problems.push(`section "${g.name}": ${i.message}.`);
    return { ...(parsed.success ? parsed.data : { name: g.name, marksPerQuestion: 0, negativeMarks: 0, blankMarks: 0 }), lines: g.rows.map((r) => Number(r._line)) };
  });
  return { sections, rows: rows.map((r) => filled.get(r)!), problems };
}

/** The same question twice in one test is always a copying slip. */
function markRepeats(rows: RawRow[], preview: PreviewRow[]) {
  const seen = new Map<string, string>();
  rows.forEach((r, i) => {
    if (!r.question) return;
    const id = [r.question, r.image_url ?? "", ...OPTION_COLUMNS.map((c) => r[c] ?? "")].join("\u0000").toLowerCase();
    const before = seen.get(id);
    if (!before) return void seen.set(id, r._line);
    preview[i].ok = false;
    preview[i].errors.push(`This repeats the question in row ${before}.`);
  });
}

/** The test adds option E itself, so a file that fills in E, or stops before D, would shift the letters. */
function markSkipOption(preview: PreviewRow[]) {
  for (const r of preview) {
    if (r.options === SKIP_NEEDS_OPTIONS) continue;
    r.ok = false;
    r.errors.push(`This test adds option E (skip) itself, so fill in options A to D only. This row has ${r.options}.`);
  }
}

/** Checks a whole file. If nothing is wrong, keeps it for an hour so "Create draft test" makes exactly what was shown. */
export async function previewTestUpload(actor: Actor, fileName: string, bytes: Uint8Array, createMissing: boolean, planId?: string): Promise<TestUploadPreview> {
  const plan = planId ? await plannedTest(actor, planId) : null;
  const raw = await parseQuestionFile(fileName, bytes, { required: REQUIRED, dateTimes: ["opens_at", "closes_at"] });
  if (raw.length > MAX_QUESTIONS) throw new ImportError(`A test can have at most ${MAX_QUESTIONS} questions; this file has ${raw.length}.`);
  const ignored = Object.keys(raw[0]).filter((c) => c && !c.startsWith("_") && !UPLOAD_COLUMNS.includes(c));
  const { details, givenTo, problems } = await readDetails(actor, raw, plan);
  const { sections, rows, problems: sectionProblems } = readSections(raw);
  problems.push(...sectionProblems);
  const { preview, valid } = await validateImport(actor, rows, { createMissing });
  markRepeats(rows, preview);
  if (details?.skipOption) markSkipOption(preview);

  let batchId: string | null = null;
  if (details && problems.length === 0 && preview.every((r) => r.ok)) {
    const test: StoredTest = { details, sections, ...(plan && { planId: plan.id }) };
    const b = await ImportBatch.create({ user: new mongoose.Types.ObjectId(actor.id), fileName, rows: valid, test, createMissing, expiresAt: new Date(Date.now() + PREVIEW_TTL_MS) });
    batchId = b._id.toString();
  }
  return {
    batchId, fileName, createMissing, problems, ignored, details, givenTo,
    sections: sections.map(({ lines, ...s }) => ({ ...s, questions: lines.length })),
    rows: preview,
  };
}

/** Makes the draft test from a checked file: its questions are added to the bank, then the test. Returns the test's id. */
export async function commitTestUpload(actor: Actor, batchId: string): Promise<string> {
  const batch = await claimPreview(actor, batchId, "test");
  const { details, sections, planId } = batch.test as StoredTest;
  const rows = batch.rows as ResolvedRow[];
  // Access can change between the check and now.
  const scope = await subjectScope(actor);
  if (rows.some((r) => !inScope(scope, r.input.subjectId))) throw new ImportError("You no longer teach every subject in this file. Upload it again to see which rows.");
  const { docs } = await questionDocs(actor, rows);
  const idOfLine = new Map(rows.map((r, i) => [r.line, docs[i]._id]));
  try {
    await Question.insertMany(docs);
    const make = () => createTest(details, actor, sections.map(({ lines, ...s }) => ({ ...s, questionIds: lines.map((l) => idOfLine.get(l)!) })));
    return planId ? await makePlannedTest(actor, planId, make) : await make();
  } catch (err) {
    // All or nothing: without its test, a failed upload would leave loose copies in the bank.
    await Question.deleteMany({ _id: { $in: docs.map((d) => d._id) } });
    if (err instanceof FieldError || err instanceof AdminRuleError || err instanceof NotFoundError) throw new ImportError(`${err.message.replace(/\.$/, "")}. Upload the file again.`);
    throw err;
  }
}
