import mongoose from "mongoose";
import { readSheet } from "read-excel-file/node";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { AuditLog, Batch, Chapter, Course, ExamCategory, ImportBatch, Question, Subject, TeacherAssignment, Topic } from "@/lib/db/models";
import { toCsv } from "@/lib/csv";
import { encodeTable, exportTable } from "@/lib/questions/export";
import { IMPORT_COLUMNS, ImportError, commitImport, parseQuestionFile, previewImport } from "@/lib/questions/import";
import { questionTemplate } from "@/lib/questions/template";
import { toWorkbook, toXlsx } from "@/lib/questions/xlsx";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const enc = (s: string) => new TextEncoder().encode(s);
const row = (over: Record<string, string> = {}) => {
  const base: Record<string, string> = {
    exam: "PAU CET", subject: "Biology", chapter: "Cell", topic: "", difficulty: "easy", question: "Powerhouse of the cell?",
    option_a: "Nucleus", option_b: "Mitochondria", option_c: "Ribosome", option_d: "", option_e: "", option_f: "",
    correct: "B", explanation: "ATP.", marks: "4", negative_marks: "1", image_url: "",
  };
  const r = { ...base, ...over };
  return IMPORT_COLUMNS.map((c) => r[c] ?? "");
};
const csv = (...rows: string[][]) => enc(toCsv([IMPORT_COLUMNS, ...rows]));

async function setup() {
  const exam = await ExamCategory.create({ name: "Punjab Agricultural University CET", shortName: "PAU CET", slug: "pau-cet" });
  const course = await Course.create({ title: "Crash", slug: "crash", examCategory: exam._id, price: 1 });
  const batch = await Batch.create({ course: course._id, name: "Morning", startDate: new Date() });
  const [bio] = await Subject.create([{ name: "Biology" }, { name: "Chemistry" }]);
  await Chapter.create({ name: "Cell", subject: bio._id });
  const users = mongoose.connection.db!.collection("users");
  const admin = { id: (await users.insertOne({ email: "a@x.com", name: "A", role: "admin" })).insertedId.toString(), role: "admin" as const };
  const teacher = { id: (await users.insertOne({ email: "t@x.com", name: "T", role: "teacher" })).insertedId.toString(), role: "teacher" as const };
  await TeacherAssignment.create({ teacher: teacher.id, batch: batch._id, subjects: [bio._id] });
  return { admin, teacher, bio };
}

describe("reading files", () => {
  it("reads CSV and XLSX into the same rows, with loose headers", async () => {
    const table = [IMPORT_COLUMNS.map((c) => c.replace("_", " ").toUpperCase()), row({ question: "Line 1\nLine 2", option_a: "=SUM(1)" })];
    const fromCsv = await parseQuestionFile("q.csv", enc(toCsv(table)));
    const fromXlsx = await parseQuestionFile("q.xlsx", toXlsx(table));
    expect(fromCsv).toEqual(fromXlsx);
    expect(fromCsv[0]).toMatchObject({ subject: "Biology", option_b: "Mitochondria", question: "Line 1\nLine 2", option_a: "=SUM(1)", negative_marks: "1" });
  });

  it("refuses unusable files", async () => {
    await expect(parseQuestionFile("q.txt", enc("x"))).rejects.toThrow(".csv or .xlsx");
    await expect(parseQuestionFile("q.csv", enc("subject,question\nBio,Q"))).rejects.toThrow("Missing: option_a, option_b, correct");
    await expect(parseQuestionFile("q.csv", enc(IMPORT_COLUMNS.join(",")))).rejects.toThrow("no questions");
    await expect(parseQuestionFile("q.xlsx", enc("not a zip"))).rejects.toBeInstanceOf(ImportError);
    const many = Array.from({ length: 1001 }, () => row());
    await expect(parseQuestionFile("q.csv", csv(...many))).rejects.toThrow("up to 1000");
  });
});

describe("previewing and importing", () => {
  it("still accepts the original exam name after the exam is renamed", async () => {
    const s = await setup();
    await ExamCategory.updateOne({ slug: "pau-cet" }, { $set: { name: "PAU CET & BSET", shortName: "PAU CET & BSET" } });
    const p = await previewImport(s.admin, "q.csv", csv(row({ exam: "PAU CET" }), row({ exam: "PAU CET & BSET", question: "Another?" })), false);
    expect(p).toMatchObject({ validCount: 2, errorCount: 0 });
  });

  it("reports each row's problems and imports only the good rows", async () => {
    const s = await setup();
    const p = await previewImport(s.admin, "q.csv", csv(
      row(),
      row({ subject: "Physics" }),
      row({ correct: "D" }),
      row({ option_c: "", option_d: "Extra" }),
      row({ difficulty: "tricky", marks: "abc" }),
      row({ chapter: "Genetics", topic: "Mendel" }),
      row({ exam: "NEET" }),
      row({ image_url: "javascript:alert(1)" }),
    ), false);
    expect(p.validCount).toBe(1);
    expect(p.errorCount).toBe(7);
    const err = (line: number) => p.preview.find((r) => r.line === line)!.errors.join(" | ");
    expect(err(3)).toContain('Subject "Physics" doesn\'t exist');
    expect(err(4)).toContain("there is no option D");
    expect(err(5)).toContain("without gaps");
    expect(err(6)).toContain("must be easy, medium or hard");
    expect(err(6)).toContain("Marks");
    expect(err(7)).toContain('Chapter "Genetics" isn\'t in Biology');
    expect(err(8)).toContain('Exam "NEET" doesn\'t exist');
    expect(err(9)).toContain("https://");

    const r = await commitImport(s.admin, p.batchId!);
    expect(r).toEqual({ imported: 1, skipped: 7, chapters: 0, topics: 0 });
    const q = await Question.findOne().lean();
    expect(q).toMatchObject({ text: "Powerhouse of the cell?", difficulty: "easy", defaultMarks: 4, defaultNegative: 1 });
    expect(q!.options.map((o) => o.text)).toEqual(["Nucleus", "Mitochondria", "Ribosome"]);
    expect(q!.correctOptionId).toBe(q!.options[1].id);
    expect(await AuditLog.countDocuments({ action: "question.imported" })).toBe(1);
    await expect(commitImport(s.admin, p.batchId!)).rejects.toThrow("already imported");
  });

  it("creates missing chapters and topics only when asked, once each", async () => {
    const s = await setup();
    const p = await previewImport(s.admin, "q.csv", csv(row({ chapter: "Genetics", topic: "Mendel" }), row({ chapter: "genetics", topic: "mendel" }), row({ chapter: "Cell", topic: "Membrane" })), true);
    expect(p.validCount).toBe(3);
    expect(p.preview[0].creates).toEqual(['chapter "Genetics"', 'topic "Mendel"']);
    expect(await commitImport(s.admin, p.batchId!)).toEqual({ imported: 3, skipped: 0, chapters: 1, topics: 2 });
    expect(await Chapter.countDocuments({ subject: s.bio._id })).toBe(2);
    expect(await Topic.countDocuments()).toBe(2);
    const qs = await Question.find().lean();
    expect(new Set(qs.slice(0, 2).map((q) => q.topic!.toString())).size).toBe(1);
  });

  it("keeps teachers to their subjects and their own previews", async () => {
    const s = await setup();
    const p = await previewImport(s.teacher, "q.csv", csv(row(), row({ subject: "Chemistry", chapter: "" })), false);
    expect(p.preview[1].errors).toEqual(["You don't teach Chemistry."]);
    await expect(commitImport(s.admin, p.batchId!)).rejects.toBeInstanceOf(ImportError);
    expect((await commitImport(s.teacher, p.batchId!)).imported).toBe(1);
  });

  it("expires previews", async () => {
    const s = await setup();
    const p = await previewImport(s.admin, "q.csv", csv(row()), false);
    await ImportBatch.updateOne({ _id: p.batchId }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    await expect(commitImport(s.admin, p.batchId!)).rejects.toThrow("expired");
  });
});

describe("export", () => {
  it("round-trips through import in both formats and defuses formulas in CSV", async () => {
    const s = await setup();
    const p = await previewImport(s.admin, "q.csv", csv(row({ option_a: "=1+1", question: "Q one" }), row({ question: "Q two", difficulty: "hard", negative_marks: "0.25" })), false);
    await commitImport(s.admin, p.batchId!);
    const table = await exportTable(s.admin, {});
    expect(table[0]).toEqual(IMPORT_COLUMNS);
    expect(table[2]).toEqual(row({ question: "Q two", difficulty: "hard", negative_marks: "0.25" }));

    const asCsv = encodeTable(table, "csv").body as string;
    expect(asCsv).toContain(`"'=1+1"`);
    const back = await parseQuestionFile("e.csv", enc(asCsv));
    expect(back[0].option_a).toBe("=1+1");

    const asXlsx = encodeTable(table, "xlsx").body as Uint8Array;
    const sheet = await readSheet(Buffer.from(asXlsx));
    expect(sheet[2].map((v) => (v == null ? "" : String(v)))).toEqual(table[2]);

    await Question.deleteMany({});
    const again = await previewImport(s.admin, "e.xlsx", asXlsx, false);
    expect(again.validCount).toBe(2);
  });

  it("offers a template that uploads cleanly, with a guide and the teacher's own chapters", async () => {
    const s = await setup();
    const chem = (await Subject.findOne({ name: "Chemistry" }))!;
    await Chapter.create({ name: "Bonding", subject: chem._id });
    const sheets = await questionTemplate(s.teacher);
    expect(sheets.map((x) => x.name)).toEqual(["Questions", "How to fill", "Chapters and topics"]);
    const guide = sheets[1].rows.map((r) => r[0]);
    for (const column of IMPORT_COLUMNS) expect(guide).toContain(column);
    expect(sheets[2].rows.some((r) => r[0] === "Biology" && r[1] === "Cell")).toBe(true);
    expect(sheets[2].rows.flat()).not.toContain("Bonding"); // they don't teach Chemistry
    expect((await questionTemplate(s.admin))[2].rows.flat()).toContain("Bonding");
    const p = await previewImport(s.teacher, "t.xlsx", toWorkbook(sheets), false);
    expect(p).toMatchObject({ validCount: 2, errorCount: 0 });
  });

  it("exports only the teacher's subjects", async () => {
    const s = await setup();
    const chem = await Subject.findOne({ name: "Chemistry" });
    await Question.create({ text: "Chem q", options: [{ id: "aaaa1111", text: "x" }, { id: "bbbb2222", text: "y" }], correctOptionId: "aaaa1111", subject: chem!._id, createdBy: new mongoose.Types.ObjectId() });
    expect(await exportTable(s.teacher, {})).toHaveLength(1);
    expect(await exportTable(s.admin, {})).toHaveLength(2);
  });
});
