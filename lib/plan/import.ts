import mongoose from "mongoose";
import type { Actor } from "@/lib/admin/actor";
import { writeAudit } from "@/lib/audit/write-audit";
import { connectDB } from "@/lib/db/connect";
import { ImportBatch, PlanItem, Subject } from "@/lib/db/models";
import { readDay } from "@/lib/exams/upload-fields";
import { ImportError, PREVIEW_TTL_MS, claimPreview, parseQuestionFile, type RawRow } from "@/lib/questions/import";
import type { Sheet } from "@/lib/questions/xlsx";
import { ALL_SUBJECTS, PLAN_LABELS, type PlanKind } from "./labels";
import { planBatchOptions, planChecker, planDoc, planSubjects } from "./plan";
import { planItemSchema, type PlanItemInput } from "./schema";

/* One file adds many lines to the study plan. It is checked first, then saved whole or not at all. */

export const PLAN_COLUMNS = ["kind", "subject", "unit", "title", "syllabus", "from", "to", "for"];
const REQUIRED = ["kind", "subject", "title", "from", "for"];

export type PlanPreviewRow = { line: number; errors: string[]; kind: string; subject: string; unit: string; title: string; syllabus: string; fromDay: string; toDay: string; for: string };
/** `batchId` is set only when every row is right. */
export type PlanPreview = { batchId: string | null; fileName: string; rows: PlanPreviewRow[]; /** Columns that aren't in the template. */ ignored: string[] };

const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const KINDS: Record<string, PlanKind> = {
  classes: "classes", class: "classes", pyq: "pyq", pyqs: "pyq", "previous year questions": "pyq", test: "test", "mock test": "test",
  revision: "revision", doubts: "revision", "revision and doubts": "revision",
};
/** Which column holds each field, for error messages. */
const COLUMN_OF: Record<string, string> = { subjectId: "subject", fromDay: "from", toDay: "to", batches: "for" };
const sameLine = (r: { kind: string; title: string; subjectId: string; fromDay: string }) => [r.kind, plain(r.title), r.subjectId, r.fromDay].join("|");

async function check(actor: Actor, raw: RawRow[]): Promise<{ rows: PlanPreviewRow[]; valid: PlanItemInput[] }> {
  await connectDB();
  const [problemWith, options, subjects] = await Promise.all([planChecker(actor), planBatchOptions(actor), Subject.find({}, { name: 1 }).lean()]);
  const subjectOf = new Map(subjects.map((s) => [plain(s.name), s._id.toString()]));
  const batchOf = new Map([...options.courses, ...options.series].map((o) => [plain(o.label), o.value]));
  const existing = new Map<string, Set<string>>();
  for (const d of await PlanItem.find({}, { kind: 1, title: 1, subject: 1, fromDay: 1, batches: 1 }).lean()) {
    const key = sameLine({ ...d, subjectId: d.subject?.toString() ?? "" });
    existing.set(key, new Set([...(existing.get(key) ?? []), ...d.batches.map(String)]));
  }
  const inFile = new Map<string, { line: number; batches: string[] }[]>();
  const valid: PlanItemInput[] = [];

  const rows = raw.map((r): PlanPreviewRow => {
    const line = Number(r._line);
    const errors: string[] = [];
    const kind = KINDS[plain(r.kind)];
    if (!kind) errors.push(`kind: "${r.kind}" isn't one of ${Object.values(PLAN_LABELS).join(", ")}.`);
    const all = plain(r.subject) === plain(ALL_SUBJECTS);
    const subjectId = all ? "" : subjectOf.get(plain(r.subject));
    if (subjectId === undefined) errors.push(r.subject ? `subject: "${r.subject}" doesn't exist. Use the name under Subjects.` : `subject: write one, or "${ALL_SUBJECTS}" for a full test.`);
    const day = (c: "from" | "to") => {
      if (!r[c]) return "";
      const d = readDay(r[c]);
      if (!d) errors.push(`${c}: "${r[c]}" isn't a date. Use one such as 12/01/2027 (day first).`);
      return d ?? "";
    };
    const [fromDay, toDay] = [day("from"), day("to")];
    const batches: string[] = [];
    for (const name of (r.for ?? "").split(/[;\n]/).map((s) => s.trim()).filter(Boolean)) {
      const id = batchOf.get(plain(name));
      if (id) batches.push(id);
      else errors.push(`for: "${name}" isn't one of your batches or test series. Copy the name from the template's second sheet.`);
    }
    if (errors.length === 0) {
      const parsed = planItemSchema.safeParse({ kind, unit: r.unit ?? "", title: r.title, syllabus: r.syllabus ?? "", subjectId, fromDay, toDay, batches });
      if (!parsed.success) errors.push(...parsed.error.issues.map((i) => `${COLUMN_OF[String(i.path[0])] ?? String(i.path[0])}: ${i.message}.`));
      else {
        const wrong = problemWith(parsed.data);
        if (wrong) errors.push(`${COLUMN_OF[wrong.field] ?? wrong.field}: ${wrong.message}.`);
        const key = sameLine(parsed.data);
        // Uploading a file twice would otherwise show every line twice.
        if (batches.some((b) => existing.get(key)?.has(b))) errors.push("This is already in the study plan.");
        const twin = inFile.get(key)?.find((x) => x.batches.some((b) => batches.includes(b)));
        if (twin) errors.push(`This repeats row ${twin.line}.`);
        inFile.set(key, [...(inFile.get(key) ?? []), { line, batches }]);
        if (errors.length === 0) valid.push(parsed.data);
      }
    }
    return {
      line, errors, kind: kind ? PLAN_LABELS[kind] : r.kind, subject: r.subject, unit: r.unit ?? "", title: r.title, syllabus: r.syllabus ?? "",
      fromDay, toDay: toDay || fromDay, for: r.for ?? "",
    };
  });
  return { rows, valid };
}

/** Checks a file. If every row is right it is kept for an hour, so "Add to the plan" saves exactly what was shown. */
export async function previewPlan(actor: Actor, fileName: string, bytes: Uint8Array): Promise<PlanPreview> {
  const raw = await parseQuestionFile(fileName, bytes, { required: REQUIRED, rowName: "entries" });
  const { rows, valid } = await check(actor, raw);
  let batchId: string | null = null;
  if (valid.length === rows.length) {
    const b = await ImportBatch.create({ user: new mongoose.Types.ObjectId(actor.id), fileName, rows: valid, plan: true, expiresAt: new Date(Date.now() + PREVIEW_TTL_MS) });
    batchId = b._id.toString();
  }
  return { batchId, fileName, rows, ignored: Object.keys(raw[0]).filter((c) => c && !c.startsWith("_") && !PLAN_COLUMNS.includes(c)) };
}

/** Saves a checked file once. Returns how many lines were added and the month to open. */
export async function commitPlan(actor: Actor, batchId: string): Promise<{ added: number; month: string }> {
  const batch = await claimPreview(actor, batchId, "plan");
  const rows = batch.rows as PlanItemInput[];
  // Batches and assignments can change between the check and now.
  const problemWith = await planChecker(actor);
  if (rows.some((r) => problemWith(r))) throw new ImportError("Your batches or subjects have changed since this file was checked. Upload it again.");
  const createdBy = new mongoose.Types.ObjectId(actor.id);
  const docs = rows.map((r) => ({ _id: new mongoose.Types.ObjectId(), ...planDoc(r, actor), createdBy }));
  try {
    await PlanItem.insertMany(docs);
  } catch (err) {
    await PlanItem.deleteMany({ _id: { $in: docs.map((d) => d._id) } }); // whole or not at all
    throw err;
  }
  await writeAudit({ actorId: actor.id, actorRole: actor.role, action: "plan.uploaded", targetType: "import", targetId: batchId, meta: { fileName: batch.fileName, added: docs.length } });
  return { added: docs.length, month: rows.map((r) => r.fromDay).sort()[0].slice(0, 7) };
}

/** The file staff fill in: a sheet with two example rows, and one that explains each column and lists the names to use. */
export async function planTemplate(actor: Actor): Promise<Sheet[]> {
  const [{ courses, series }, subjects] = await Promise.all([planBatchOptions(actor), planSubjects(actor)]);
  const subject = (subjects.find((s) => s.label === "Biology") ?? subjects[0])?.label ?? "";
  const kinds = Object.values(PLAN_LABELS);
  const names = (list: { label: string }[]) => list.map((o) => o.label);
  return [
    {
      name: "Study plan",
      rows: [
        PLAN_COLUMNS,
        [PLAN_LABELS.classes, subject, "Example: Plant Kingdom", "Plant Kingdom", "", "18/01/2027", "20/01/2027", courses[0]?.label ?? ""],
        [PLAN_LABELS.test, subject, "Example: Plant Kingdom", "Biology test 2", "Chapter 3: Plant Kingdom", "24/01/2027", "", series[0]?.label ?? courses[0]?.label ?? ""],
      ],
      widths: [20, 16, 34, 34, 44, 13, 13, 50],
      highlight: REQUIRED,
      choices: { kind: kinds, subject: [...names(subjects), ALL_SUBJECTS] },
    },
    {
      name: "How to fill",
      rows: [
        ["Column", "Needed?", "What to write"],
        ["(the file)", "", "Each row is one line of the study plan. Delete the two example rows first. Keep the column names in the first row."],
        ["kind", "Yes", `One of: ${kinds.join(", ")}.`],
        ["subject", "Yes", `One of: ${names(subjects).join(", ")}. An admin can write "${ALL_SUBJECTS}" for a full test.`],
        ["unit", "No", "The chapter or chapters this belongs to. Rows with the same unit are shown together as steps: classes, PYQs, test."],
        ["title", "Yes", "What students see, such as the chapter's name."],
        ["syllabus", "No", "What a test covers."],
        ["from", "Yes", "The first day, day first: 12/01/2027."],
        ["to", "No", "The last day. Blank means one day."],
        ["for", "Yes", "Who it is for. Separate several with ; A test can be for test series or for batches. Everything else is for batches only."],
        ...names(courses).map((n) => ["(batch)", "", n]),
        ...names(series).map((n) => ["(test series)", "", n]),
      ],
      widths: [18, 10, 110],
    },
  ];
}
