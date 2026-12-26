import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { examWorld } from "../helpers/exams";
import { makeSeries } from "../helpers/series";
import { AuditLog, Batch, Course, PlanItem, Subject, TeacherAssignment } from "@/lib/db/models";
import { PLAN_COLUMNS, commitPlan, planTemplate, previewPlan } from "@/lib/plan/import";
import { commitImport } from "@/lib/questions/import";
import { encodeTable } from "@/lib/questions/export";
import { toWorkbook } from "@/lib/questions/xlsx";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const file = (...rows: string[][]) => new TextEncoder().encode(encodeTable([PLAN_COLUMNS, ...rows], "csv").body as string);
const CLASSES = ["Classes", "Biology", "Cell", "Cell", "", "12/01/2027", "15/01/2027", "Crash: Morning"];
const TEST = ["Test", "Biology", "Cell", "Cell test", "Chapter 1", "18 Jan 2027", "", "PAU Test Series"];

async function world() {
  const w = await examWorld();
  return { ...w, s: await makeSeries(w) };
}
const errors = async (w: Awaited<ReturnType<typeof world>>, row: string[], actor: { id: string; role: "admin" | "teacher" } = w.admin) => {
  const p = await previewPlan(actor, "p.csv", file(row));
  expect(p.batchId === null).toBe(p.rows[0].errors.length > 0);
  return p.rows[0].errors.join(" ");
};

describe("uploading a study plan", () => {
  it("adds every row of a right file, once", async () => {
    const w = await world();
    const p = await previewPlan(w.admin, "plan.csv", file(CLASSES, [...TEST.slice(0, 7), "PAU Test Series"], ["pyqs", "biology", "Cell", "Cell PYQs", "", "2027-01-16", "", "crash: morning; Crash: Evening"]));
    expect(p.rows.flatMap((r) => r.errors)).toEqual([]);
    expect(await PlanItem.countDocuments()).toBe(0); // nothing saved by checking
    await expect(commitImport(w.admin, p.batchId!)).rejects.toThrow("expired"); // never taken as questions
    await expect(commitPlan(w.teacher, p.batchId!)).rejects.toThrow("expired"); // only by who checked it
    expect(await commitPlan(w.admin, p.batchId!)).toEqual({ added: 3, month: "2027-01" });
    expect(await PlanItem.find().sort({ fromDay: 1 }).lean()).toMatchObject([
      { kind: "classes", unit: "Cell", fromDay: "2027-01-12", toDay: "2027-01-15" },
      { kind: "pyq", fromDay: "2027-01-16", toDay: "2027-01-16", batches: [w.a._id, w.b._id] },
      { kind: "test", title: "Cell test", syllabus: "Chapter 1", fromDay: "2027-01-18", toDay: "2027-01-18" },
    ]);
    expect(await AuditLog.countDocuments({ action: "plan.uploaded" })).toBe(1);
    await expect(commitPlan(w.admin, p.batchId!)).rejects.toThrow("already imported");
    expect(await errors(w, CLASSES)).toContain("already in the study plan");
  });

  it("explains each wrong row, and keeps nothing when one is wrong", async () => {
    const w = await world();
    const change = (row: string[], at: Record<number, string>) => row.map((v, i) => at[i] ?? v);
    expect(await errors(w, change(CLASSES, { 1: "Botany" }))).toContain('"Botany" doesn\'t exist');
    expect(await errors(w, change(CLASSES, { 1: "" }))).toContain("subject:");
    expect(await errors(w, change(CLASSES, { 0: "Lunch" }))).toContain("isn't one of Classes, PYQs");
    expect(await errors(w, change(CLASSES, { 6: "11/01/2027" }))).toContain("to: The last day is before the first day");
    expect(await errors(w, change(CLASSES, { 5: "31/02/2027" }))).toContain("isn't a date");
    expect(await errors(w, change(CLASSES, { 5: "" }))).toContain("from: First day is required");
    expect(await errors(w, change(CLASSES, { 7: "PAU Test Series" }))).toContain("can only have tests");
    expect(await errors(w, change(CLASSES, { 7: "Crash: Night" }))).toContain("isn't one of your batches");
    expect(await errors(w, change(CLASSES, { 7: "" }))).toContain("for: Choose who this is for");
    expect(await errors(w, change(CLASSES, { 1: "All subjects" }))).toContain("subject: Choose a subject");
    expect(await errors(w, change(TEST, { 1: "All subjects" }))).toBe("");
    const p = await previewPlan(w.admin, "p.csv", file(CLASSES, CLASSES));
    expect(p.batchId).toBeNull();
    expect(p.rows.map((r) => r.errors)).toEqual([[], ["This repeats row 2."]]);
    expect(await PlanItem.countDocuments()).toBe(0);
  });

  it("lets teachers upload only their own subjects and batches, still checked when saving", async () => {
    const w = await world();
    expect(await errors(w, ["Classes", "Chemistry", "", "Atoms", "", "12/01/2027", "", "Crash: Morning"], w.teacher)).toContain("where you teach this subject");
    expect(await errors(w, [...CLASSES.slice(0, 7), "Crash: Evening"], w.teacher)).toContain("isn't one of your batches");
    const p = await previewPlan(w.teacher, "p.csv", file(CLASSES));
    await TeacherAssignment.deleteMany({});
    await expect(commitPlan(w.teacher, p.batchId!)).rejects.toThrow("have changed");
    expect(await PlanItem.countDocuments()).toBe(0);
  });

  it("gives a template that can be uploaded as it is", async () => {
    const w = await world();
    const p = await previewPlan(w.admin, "t.xlsx", toWorkbook(await planTemplate(w.admin)));
    expect(p.rows.map((r) => r.errors)).toEqual([[], []]);
    expect(p.ignored).toEqual([]);
  });

  it("accepts the Class XI schedule of 2027 in docs/schedules", async () => {
    const w = await examWorld();
    await Subject.create([{ name: "Physics" }, { name: "Mathematics" }]);
    for (const name of ["PAU CET & BSET", "PPMET & Nursing"]) {
      const c = await Course.create({ title: `${name} Course 2027`, slug: name.slice(0, 3), examCategory: w.exam._id, price: 1 });
      await Batch.create({ course: c._id, name: "Fateh Batch 2027", startDate: new Date() });
      await makeSeries(w, { title: `${name} Test Series 2027`, includedIn: [c._id.toString()] });
    }
    const p = await previewPlan(w.admin, "fateh.csv", readFileSync("docs/schedules/fateh-2027-class-xi.csv"));
    expect(p.rows.filter((r) => r.errors.length)).toEqual([]);
    await commitPlan(w.admin, p.batchId!);
    const tests = await PlanItem.find({ kind: "test" }).populate<{ subject: { name: string } }>("subject").lean();
    const count = (name: string) => tests.filter((t) => t.subject.name === name).length;
    expect(["Mathematics", "Biology", "Physics", "Chemistry"].map(count)).toEqual([17, 13, 11, 8]);
  });
});
