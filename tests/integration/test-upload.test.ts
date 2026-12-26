import { readSheet } from "read-excel-file/node";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { toCsv } from "@/lib/csv";
import { Batch, Chapter, ImportBatch, Question, Subject, TeacherAssignment, Test } from "@/lib/db/models";
import { publishTest, testBatchOptions } from "@/lib/exams/builder";
import { UPLOAD_COLUMNS, commitTestUpload, previewTestUpload } from "@/lib/exams/upload";
import { readDateTime, readShowAnswers, readTestType, readYesNo } from "@/lib/exams/upload-fields";
import { uploadTemplate } from "@/lib/exams/upload-template";
import { getPlanItem, savePlanItem } from "@/lib/plan/plan";
import { ImportError, commitImport, parseQuestionFile, previewImport } from "@/lib/questions/import";
import { toWorkbook } from "@/lib/questions/xlsx";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { examWorld } from "../helpers/exams";
import { makeSeries } from "../helpers/series";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

type Row = Record<string, string>;
let n = 0;
const TEST = { test_title: "Full test 1", test_series: "PAU Test Series", duration_minutes: "120" };
const q = (over: Row = {}): Row => ({ subject: "Biology", question: `Uploaded question ${++n}`, option_a: "One", option_b: "Two", correct: "B", ...over });
const file = (...rows: Row[]) => new TextEncoder().encode(toCsv([UPLOAD_COLUMNS, ...rows.map((r) => UPLOAD_COLUMNS.map((c) => r[c] ?? ""))]));
const world = async () => {
  const w = await examWorld();
  return { w, s: await makeSeries(w) };
};

describe("reading the test's own cells", () => {
  it("reads dates day first, and says when the time is missing", () => {
    for (const v of ["2027-01-10 10:00", "2027-01-10T10:00", "10/01/2027 10:00 AM", "10-1-2027 10:00", "10 Jan 2027, 10:00 am", "10.01.2027 10.00"]) expect(readDateTime(v), v).toBe("2027-01-10T10:00");
    expect(readDateTime("10/01/2027 12:30 AM")).toBe("2027-01-10T00:30");
    expect(readDateTime("10/01/2027 12:30 PM")).toBe("2027-01-10T12:30");
    expect(readDateTime("10/01/2027")).toBe("date-only");
    for (const v of ["31/02/2027 10:00", "10/13/2027 10:00", "10/01/27 10:00", "10/01/2027 25:00", "10/01/2027 13:00 PM", "soon"]) expect(readDateTime(v), v).toBeNull();
  });

  it("accepts labels, short names and yes or no", () => {
    expect(["Full-length test", "full length", "mock", "Previous year paper", "chapter"].map(readTestType)).toEqual(["mock", "mock", "mock", "pyq", "chapter"]);
    expect(readTestType("exam")).toBeNull();
    expect(["Straight after submitting", "after_window", "manual"].map(readShowAnswers)).toEqual(["immediate", "after_window", "manual"]);
    expect(["Yes", "n", "TRUE", "maybe"].map(readYesNo)).toEqual([true, false, true, null]);
  });
});

describe("a correct file", () => {
  it("makes a draft series test with its sections, marks and questions in order", async () => {
    const { w, s } = await world();
    const p = await previewTestUpload(w.admin, "t.csv", file(
      q({ ...TEST, opens_at: "10/01/2099 10:00 AM", closes_at: "11/01/2099 10:00 AM", pass_mark: "40%", section: "Biology A", marks: "4", negative_marks: "1", question: "First" }),
      q({ question: "Second" }),
      q({ section: "Biology B", marks: "2", question: "Third", chapter: "New chapter" }),
      q({ section: "biology a", marks: "4.0", question: "Fourth" }),
    ), true);
    expect(p).toMatchObject({ problems: [], ignored: [], givenTo: ["PAU Test Series"], sections: [{ name: "Biology A", questions: 3 }, { name: "Biology B", questions: 1, negativeMarks: 0 }] });
    expect(await Question.countDocuments()).toBe(0); // checking saves nothing

    const t = (await Test.findById(await commitTestUpload(w.admin, p.batchId!)).lean())!;
    expect(t).toMatchObject({ title: "Full test 1", area: "series", type: "mock", status: "draft", durationMin: 120, passingPercent: 40, maxAttempts: 1, shuffleQuestions: true, shuffleOptions: false });
    expect(t.windowStart!.toISOString()).toBe("2099-01-10T04:30:00.000Z");
    expect(t.batches.map(String)).toEqual([s.batchId]);
    expect(t.sections.map((x) => [x.name, x.marksPerQuestion, x.negativeMarks])).toEqual([["Biology A", 4, 1], ["Biology B", 2, 0]]);
    const text = async (i: number) => Promise.all(t.sections[i].questions.map(async (x) => (await Question.findById(x.questionId).lean())!.text));
    expect(await text(0)).toEqual(["First", "Second", "Fourth"]);
    expect(await text(1)).toEqual(["Third"]);
    expect(await Question.findOne({ text: "Second" }).lean()).toMatchObject({ defaultMarks: 4, defaultNegative: 1 });
    expect(await Chapter.countDocuments({ name: "New chapter" })).toBe(1);

    await publishTest(t._id.toString(), w.admin);
    await expect(commitTestUpload(w.admin, p.batchId!)).rejects.toThrow("already imported"); // a double click makes one test
    expect(await Test.countDocuments()).toBe(1);
  });

  it("becomes a planned test, which fills in what the file leaves blank", async () => {
    const { w, s } = await world();
    const planId = await savePlanItem(w.admin, { kind: "test", unit: "", title: "Biology test 1", syllabus: "", subjectId: w.bio._id.toString(), fromDay: "2027-01-17", toDay: "2027-01-17", batches: [s.batchId] });
    const bytes = file(q({ duration_minutes: "60" }));
    expect((await previewTestUpload(w.admin, "t.csv", bytes, false)).batchId).toBeNull(); // without the plan, the title is missing
    const [p, again] = [await previewTestUpload(w.admin, "t.csv", bytes, false, planId), await previewTestUpload(w.admin, "t.csv", bytes, false, planId)];
    expect(p).toMatchObject({ problems: [], givenTo: ["PAU Test Series"], details: { title: "Biology test 1", type: "chapter" } });
    const testId = await commitTestUpload(w.admin, p.batchId!);
    expect((await getPlanItem(w.admin, planId))!.test).toMatchObject({ id: testId, status: "draft" });
    // A second file for the same entry makes nothing, and leaves no questions behind.
    await expect(commitTestUpload(w.admin, again.batchId!)).rejects.toThrow("already been made");
    expect([await Test.countDocuments(), await Question.countDocuments()]).toEqual([1, 1]);
    await expect(previewTestUpload(w.teacher, "t.csv", bytes, false, planId)).rejects.toThrow("only entries of subjects you teach");
  });

  it("can go to several series, or be free without one", async () => {
    const { w } = await world();
    await makeSeries(w, { title: "PPMET Test Series" });
    expect(await previewTestUpload(w.admin, "t.csv", file(q({ ...TEST, test_series: "pau test series; PPMET Test Series" })), false)).toMatchObject({ problems: [], givenTo: ["PAU Test Series", "PPMET Test Series"] });
    expect((await previewTestUpload(w.admin, "t.csv", file(q({ ...TEST, test_series: "", free: "yes" })), false)).batchId).toBeTruthy();
    expect((await previewTestUpload(w.admin, "t.csv", file(q({ ...TEST, test_series: "" })), false)).problems).toEqual(["test_series: Choose at least one test series, or make the test free."]);
  });
});

describe("a file for course students only", () => {
  it("takes course batches, but not together with a series", async () => {
    const { w } = await world();
    const [batch] = (await testBatchOptions(w.admin, "course")).filter((b) => b.value === w.a._id.toString());
    const p = await previewTestUpload(w.admin, "t.csv", file(q({ ...TEST, test_series: batch.label })), false);
    expect(p).toMatchObject({ problems: [], givenTo: [batch.label], details: { area: "course" } });
    expect(await Test.findById(await commitTestUpload(w.admin, p.batchId!)).lean()).toMatchObject({ area: "course", batches: [w.a._id] });
    const both = await previewTestUpload(w.admin, "t.csv", file(q({ ...TEST, test_series: `PAU Test Series; ${batch.label}` })), false);
    expect(both.problems).toEqual([expect.stringContaining("not both")]);
    expect(both.batchId).toBeNull();
  });
});

describe("option E in a file", () => {
  it("keeps the setting and blank marks, and points out rows without exactly A to D", async () => {
    const { w } = await world();
    const four = { option_c: "Three", option_d: "Four" };
    const good = await previewTestUpload(w.admin, "t.csv", file(q({ ...TEST, ...four, skip_option: "yes", blank_marks: "0.25" }), q(four)), false);
    expect(good.problems).toEqual([]);
    const t = (await Test.findById(await commitTestUpload(w.admin, good.batchId!)).lean())!;
    expect([t.skipOption, t.sections[0].blankMarks]).toEqual([true, 0.25]);

    const bad = await previewTestUpload(w.admin, "t.csv", file(q({ ...TEST, ...four, skip_option: "yes" }), q({ ...four, option_e: "Skip" }), q()), false);
    expect(bad.batchId).toBeNull();
    expect(bad.rows.map((r) => [r.line, r.ok])).toEqual([[2, true], [3, false], [4, false]]);
    expect(bad.rows[1].errors[0]).toContain("fill in options A to D only");
  });
});

describe("a file with problems", () => {
  it("names each one and saves nothing", async () => {
    const { w } = await world();
    const p = await previewTestUpload(w.admin, "t.csv", file(
      q({ ...TEST, test_title: "", test_series: "NEET Series", test_type: "exam", duration_minutes: "abc", opens_at: "10/01/2099", closes_at: "31/02/2099 10:00", attempts: "0", free: "maybe" }),
    ), false);
    expect(p.batchId).toBeNull();
    const all = p.problems.join("\n");
    for (const text of [
      "test_title: Title is required.", 'test_series: "NEET Series" isn\'t one of your test series or batches. Use: PAU Test Series; Crash: ', 'test_type: "exam" isn\'t valid', 'duration_minutes: "abc" isn\'t a number.',
      "opens_at: add the time", 'closes_at: "31/02/2099 10:00" isn\'t valid', "attempts: Attempts allowed must be at least 1.", 'free: "maybe" isn\'t valid. Use yes or no.',
    ]) expect(all).toContain(text);
    expect(p.problems).toHaveLength(8);
    expect(await ImportBatch.countDocuments()).toBe(0);
  });

  it("one bad row blocks the test, with the row number as in the sheet", async () => {
    const { w } = await world();
    const p = await previewTestUpload(w.admin, "t.csv", file(q({ ...TEST, question: "Same" }), {}, q({ correct: "D" }), q({ question: "same" })), false);
    expect(p.batchId).toBeNull();
    expect(p.rows.map((r) => [r.line, r.errors])).toEqual([[2, []], [4, ["Correct answer is D, but there is no option D."]], [5, ["This repeats the question in row 2."]]]);
  });

  it("refuses two tests in one file, mixed marks in a section, a past window and too many sections", async () => {
    const { w } = await world();
    const problems = async (...rows: Row[]) => (await previewTestUpload(w.admin, "t.csv", file(...rows), false)).problems;
    expect(await problems(q(TEST), q({ test_title: "Full test 2" }))).toEqual(["test_title: row 3 differs from row 2. One file makes one test."]);
    expect(await problems(q(TEST), q(TEST))).toEqual([]); // repeating the same value is fine
    expect((await problems(q({ ...TEST, marks: "4" }), q({ marks: "2" })))[0]).toContain("marks: row 3 differs from row 2");
    expect(await problems(q({ ...TEST, closes_at: "01/01/2020 10:00" }))).toEqual(["closes_at: this time has already passed."]);
    expect(await problems(q({ ...TEST, opens_at: "10/01/2099 10:00", closes_at: "10/01/2099 11:00" }))).toEqual(["closes_at: The window must be at least as long as the test."]);
    expect((await problems(...Array.from({ length: 11 }, (_, i) => q({ ...(i ? {} : TEST), section: `S${i}` }))))[0]).toContain("at most 10 sections");
  });

  it("reports misspelt columns and refuses a file without the needed ones", async () => {
    const { w } = await world();
    const text = (cols: string[], vals: string[]) => new TextEncoder().encode(toCsv([cols, vals]));
    const base = { ...TEST, ...q() };
    const p = await previewTestUpload(w.admin, "t.csv", text([...Object.keys(base), "negative mark"], [...Object.values(base), "1"]), false);
    expect(p).toMatchObject({ ignored: ["negative_mark"], problems: [] });
    await expect(previewTestUpload(w.admin, "t.csv", text(["subject", "question"], ["a", "b"]), false)).rejects.toThrow("Missing: test_title, duration_minutes, option_a");
    await expect(previewTestUpload(w.admin, "t.csv", file(...Array.from({ length: 301 }, () => q(TEST))), false)).rejects.toThrow("at most 300 questions");
  });
});

describe("who can upload", () => {
  it("keeps a teacher to their own series and subjects", async () => {
    const { w, s } = await world();
    expect((await previewTestUpload(w.teacher, "t.csv", file(q(TEST)), false)).problems[0]).toBe('test_series: "PAU Test Series" isn\'t one of your test series or batches. Use: Crash: Morning.');
    await TeacherAssignment.create({ teacher: w.teacher.id, batch: s.batchId, subjects: [w.bio._id] });
    expect((await previewTestUpload(w.teacher, "t.csv", file(q({ ...TEST, subject: "Chemistry" })), false)).rows[0].errors).toEqual(["You don't teach Chemistry."]);
    const p = await previewTestUpload(w.teacher, "t.csv", file(q(TEST)), false);
    await expect(commitTestUpload(w.admin, p.batchId!)).rejects.toBeInstanceOf(ImportError); // someone else's preview
    expect((await Test.findById(await commitTestUpload(w.teacher, p.batchId!)).lean())!.createdBy.toString()).toBe(w.teacher.id);
  });

  it("leaves no loose questions when the series is gone by the time it is saved", async () => {
    const { w, s } = await world();
    const p = await previewTestUpload(w.admin, "t.csv", file(q(TEST)), false);
    await Batch.deleteOne({ _id: s.batchId });
    await expect(commitTestUpload(w.admin, p.batchId!)).rejects.toThrow("Upload the file again");
    expect([await Question.countDocuments(), await Test.countDocuments()]).toEqual([0, 0]);
  });

  it("never lets a test upload be saved as a question import, or the other way round", async () => {
    const { w } = await world();
    const t = await previewTestUpload(w.admin, "t.csv", file(q(TEST)), false);
    await expect(commitImport(w.admin, t.batchId!)).rejects.toBeInstanceOf(ImportError);
    const i = await previewImport(w.admin, "q.csv", file(q()), false);
    await expect(commitTestUpload(w.admin, i.batchId!)).rejects.toBeInstanceOf(ImportError);
  });
});

describe("the template", () => {
  it("has every column, explains each one, and works as downloaded", async () => {
    const { w } = await world();
    const sheets = await uploadTemplate(w.admin);
    const bytes = toWorkbook(sheets);
    const rows = await readSheet(Buffer.from(bytes));
    expect(rows[0]).toEqual(UPLOAD_COLUMNS);
    const help = (await readSheet(Buffer.from(bytes), "How to fill")).map((r) => r[0]);
    expect(UPLOAD_COLUMNS.filter((c) => !help.includes(c))).toEqual([]);
    const p = await previewTestUpload(w.admin, "aimers-test-template.xlsx", bytes, false);
    expect(p).toMatchObject({ problems: [], givenTo: ["PAU Test Series"], sections: [{ name: "Biology", questions: 2, negativeMarks: 0.25 }] });
    expect(p.batchId).toBeTruthy();
  });

  it("has a ready paper for PPMET that makes the whole test once filled in, and catches a missing question", async () => {
    const { w } = await world();
    await Subject.create([{ name: "Physics" }, { name: "English" }, { name: "Aptitude" }]);
    const [head, ...rows] = (await uploadTemplate(w.admin, "ppmet"))[0].rows.map((r) => r.map(String));
    expect(rows).toHaveLength(100);
    const fill = (skipRow: number) => rows.map((r, i) => {
      const o: Row = Object.fromEntries(head.map((c, j) => [c, r[j]]));
      if (i === 0) o.test_title = "PPMET 1";
      if (i !== skipRow) Object.assign(o, { question: `Paper question ${i}`, option_a: "1", option_b: "2", option_c: "3", option_d: "4", correct: "A" });
      return { ...o, subject: o.subject || "Aptitude" }; // no subject is called Nursing Aptitude
    });
    const p = await previewTestUpload(w.admin, "t.csv", file(...fill(-1)), false);
    expect(p.problems).toEqual([]);
    expect(p.details).toMatchObject({ durationMin: 120, skipOption: true, type: "mock" });
    expect(p.sections.map((s) => [s.name, s.questions, s.marksPerQuestion, s.negativeMarks])).toEqual(["Physics", "Chemistry", "Biology", "English", "Nursing Aptitude"].map((n) => [n, 20, 1, 0]));
    const id = await commitTestUpload(w.admin, p.batchId!);
    await publishTest(id, w.admin);

    const short = await previewTestUpload(w.admin, "t.csv", file(...fill(41)), false);
    expect(short.batchId).toBeNull();
    expect(short.rows.filter((r) => !r.ok).map((r) => r.line)).toEqual([43]);
  });

  it("offers a teacher only their own series and subjects", async () => {
    const { w, s } = await world();
    await makeSeries(w, { title: "PPMET Test Series" });
    await TeacherAssignment.create({ teacher: w.teacher.id, batch: s.batchId, subjects: [w.bio._id] });
    const text = JSON.stringify(await uploadTemplate(w.teacher));
    expect(text).toContain("PAU Test Series");
    expect(text).not.toContain("PPMET Test Series");
    expect(text).not.toContain("Chemistry");
  });
});

/** A sheet as Excel saves it: real numbers, dates and an empty row, which our own writer never makes. */
describe("a file saved by Excel", () => {
  it("keeps a date cell's time, and refuses an option Excel turned into a date", async () => {
    const { unzipSync, zipSync, strToU8, strFromU8 } = await import("fflate");
    const { w } = await world();
    const cols = ["test_title", "test_series", "duration_minutes", "opens_at", ...Object.keys(q())];
    const row = (over: Row, opens = "") => cols.map((c) => ({ ...(over as Row), opens_at: opens })[c] ?? "");
    const files = unzipSync(toWorkbook([{ name: "T", rows: [cols, row({ ...TEST, ...q() }, "DATE"), row({}), row(q({ option_a: "HALF" }))] }]));
    // 73061.4166666667 is 10 January 2100, 10:00; style 4 is a date format.
    const cell = (s: string, was: string, num: string) => s.replace(new RegExp(`<c r="(\\w+)"[^>]*><is><t[^>]*>${was}</t></is></c>`), `<c r="$1" s="4"><v>${num}</v></c>`);
    const sheet = "xl/worksheets/sheet1.xml";
    files[sheet] = strToU8(cell(cell(strFromU8(files[sheet]), "DATE", "73061.4166666667"), "HALF", "46024"));
    files["xl/styles.xml"] = strToU8(strFromU8(files["xl/styles.xml"]).replace('<cellXfs count="4">', '<cellXfs count="5">').replace("</cellXfs>", '<xf numFmtId="22" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>'));
    const bytes = zipSync(files);
    const raw = await parseQuestionFile("t.xlsx", bytes, { dateTimes: ["opens_at"] });
    expect(raw[0].opens_at).toMatch(/^2100-01-\d\dT10:00$/);
    const p = await previewTestUpload(w.admin, "t.xlsx", bytes, false);
    expect(p.problems).toEqual([]);
    expect(p.rows.map((r) => [r.line, r.errors])).toEqual([[2, []], [4, ["Excel changed option_a into a date. Format that cell as Text and type it again."]]]);
  });
});
