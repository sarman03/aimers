import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { examWorld } from "../helpers/exams";
import { enrol, makeSeries } from "../helpers/series";
import { deleteTestSeries } from "@/lib/admin/catalog/test-series";
import { deleteSubject } from "@/lib/admin/catalog/subjects";
import { AuditLog, Enrolment, PlanItem, TeacherAssignment, Test } from "@/lib/db/models";
import { addQuestions, createTest, deleteTest, publishTest, unpublishTest } from "@/lib/exams/builder";
import { saveTestForm } from "@/lib/exams/form-action";
import { deletePlanItem, getPlanItem, linkPlanToTest, listPlan, makePlannedTest, planBatchOptions, savePlanItem, testsToMake } from "@/lib/plan/plan";
import { planItemSchema, type PlanItemInput } from "@/lib/plan/schema";
import { studentPlan } from "@/lib/plan/student";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const JAN = { from: "2027-01-01", to: "2027-01-31" };

/** The course (batches a and b) includes the series. Sia has the course (batch a); Om is moved to the series only. */
async function world() {
  const w = await examWorld();
  const s = await makeSeries(w, { includedIn: [w.course._id.toString()] });
  await Enrolment.deleteMany({ student: w.other.id });
  await enrol(w.other.id, s.id, s.batchId);
  const [a, b, bio, chem] = [w.a, w.b, w.bio, w.chem].map((x) => x._id.toString());
  const input = (over: Partial<PlanItemInput> = {}): PlanItemInput => ({
    kind: "classes", unit: "Cell", title: "Cell", syllabus: "", subjectId: bio, fromDay: "2027-01-12", toDay: "2027-01-15", batches: [a], ...over,
  });
  const planned = (over: Partial<PlanItemInput> = {}) => input({ kind: "test", title: "Cell test", fromDay: "2027-01-18", toDay: "2027-01-18", batches: [s.batchId], ...over });
  const sees = async (id: string) => (await studentPlan(id, JAN)).map((p) => p.title);
  /** Makes a real draft from a planned test, with one question. */
  const make = (planId: string, actor = w.admin) => makePlannedTest(actor, planId, async () => {
    const id = await createTest(w.details({ area: "series", batches: [s.batchId] }), actor);
    await addQuestions(id, (await Test.findById(id).lean())!.sections[0].key, [await w.q()], actor);
    return id;
  });
  return { ...w, s, ids: { a, b, bio, chem }, input, planned, sees, make };
}

describe("who sees the study plan", () => {
  it("gives series students its planned tests only, and course students everything", async () => {
    const w = await world();
    await savePlanItem(w.admin, w.input());
    await savePlanItem(w.admin, w.input({ kind: "pyq", title: "Cell PYQs", fromDay: "2027-01-16", toDay: "2027-01-16" }));
    await savePlanItem(w.admin, w.input({ kind: "revision", title: "Doubts", fromDay: "2027-01-17", toDay: "2027-01-17" }));
    await savePlanItem(w.admin, w.planned());
    await savePlanItem(w.admin, w.input({ title: "Evening only", batches: [w.ids.b] }));
    expect(await w.sees(w.other.id)).toEqual(["Cell test"]);
    expect(await w.sees(w.student.id)).toEqual(["Cell", "Cell PYQs", "Doubts", "Cell test"]);
  });

  it("stops when access ends or is paused", async () => {
    const w = await world();
    await savePlanItem(w.admin, w.input());
    await savePlanItem(w.admin, w.planned());
    await Enrolment.updateOne({ student: w.other.id }, { $set: { status: "paused" } });
    await Enrolment.updateOne({ student: w.student.id }, { $set: { validUntil: new Date(Date.now() - 1000) } });
    expect(await w.sees(w.other.id)).toEqual([]);
    expect(await w.sees(w.student.id)).toEqual([]);
  });

  it("shows whatever touches the days asked for", async () => {
    const w = await world();
    await savePlanItem(w.admin, w.input({ title: "Across", fromDay: "2027-01-30", toDay: "2027-02-03" }));
    const on = async (from: string, to: string) => (await studentPlan(w.student.id, { from, to })).length;
    expect([await on("2027-02-01", "2027-02-07"), await on("2027-02-03", "2027-02-03"), await on("2027-02-04", "2027-02-28")]).toEqual([1, 1, 0]);
  });

  it("gives way to the test once published, and comes back if it is a draft again or deleted", async () => {
    const w = await world();
    const id = await savePlanItem(w.admin, w.planned());
    const testId = await w.make(id);
    expect(await w.sees(w.other.id)).toEqual(["Cell test"]); // still a draft
    await publishTest(testId, w.admin);
    expect(await w.sees(w.other.id)).toEqual([]);
    await unpublishTest(testId, w.admin);
    expect(await w.sees(w.other.id)).toEqual(["Cell test"]);
    await deleteTest(testId, w.admin);
    expect(await w.sees(w.other.id)).toEqual(["Cell test"]);
    expect((await getPlanItem(w.admin, id))!.test).toBeNull();
  });
});

describe("who changes the study plan", () => {
  it("lets a teacher change any entry of their subject and batch, also one an admin made", async () => {
    const w = await world();
    const id = await savePlanItem(w.admin, w.input());
    await savePlanItem(w.teacher, w.input({ fromDay: "2027-01-13" }), id);
    expect((await getPlanItem(w.teacher, id))).toMatchObject({ fromDay: "2027-01-13", canEdit: true, subject: "Biology" });
    expect(await AuditLog.countDocuments({ action: "plan.updated", targetId: id })).toBe(1);
    await deletePlanItem(w.teacher, id);
    expect(await PlanItem.countDocuments()).toBe(0);
  });

  it("refuses a teacher other subjects, other batches and shared entries", async () => {
    const w = await world();
    await expect(savePlanItem(w.teacher, w.input({ subjectId: w.ids.chem }))).rejects.toThrow("where you teach this subject");
    await expect(savePlanItem(w.teacher, w.input({ batches: [w.ids.b] }))).rejects.toThrow("where you teach this subject");
    await expect(savePlanItem(w.teacher, w.planned())).rejects.toThrow("where you teach this subject"); // not assigned to the series yet
    await expect(savePlanItem(w.teacher, w.planned({ subjectId: "" }))).rejects.toThrow("Only an admin");
    const shared = await savePlanItem(w.admin, w.input({ batches: [w.ids.a, w.ids.b] }));
    const chem = await savePlanItem(w.admin, w.input({ subjectId: w.ids.chem }));
    for (const id of [shared, chem]) {
      expect((await getPlanItem(w.teacher, id))!.canEdit).toBe(false);
      await expect(savePlanItem(w.teacher, w.input(), id)).rejects.toThrow("only entries of subjects you teach");
      await expect(deletePlanItem(w.teacher, id)).rejects.toThrow("only entries of subjects you teach");
    }
    expect(await listPlan(w.teacher2)).toEqual([]);
    expect(await getPlanItem(w.teacher2, shared)).toBeNull();
    await expect(savePlanItem(w.student, w.input())).rejects.toThrow();
    // A subject taught in one batch doesn't carry over to another.
    await TeacherAssignment.create({ teacher: w.teacher.id, batch: w.s.batchId, subjects: [w.chem._id] });
    await expect(savePlanItem(w.teacher, w.planned())).rejects.toThrow("where you teach this subject");
    await savePlanItem(w.teacher, w.planned({ subjectId: w.ids.chem }));
  });

  it("keeps test series for tests, and never mixes the two", async () => {
    const w = await world();
    for (const kind of ["classes", "pyq", "revision"] as const) await expect(savePlanItem(w.admin, w.input({ kind, batches: [w.s.batchId] }))).rejects.toThrow("can only have tests");
    await expect(savePlanItem(w.admin, w.planned({ batches: [w.s.batchId, w.ids.a] }))).rejects.toThrow("not both");
    const o = await planBatchOptions(w.admin);
    expect([o.courses.map((x) => x.label), o.series.map((x) => x.label)]).toEqual([["Crash: Evening", "Crash: Morning"], ["PAU Test Series"]]);
  });

  it("checks the days", () => {
    const base = { kind: "classes", title: "Cell", subjectId: "a".repeat(24), batches: ["b".repeat(24)], fromDay: "2027-01-12" };
    const error = (over: object) => planItemSchema.safeParse({ ...base, ...over }).error?.issues.map((i) => i.message);
    expect(planItemSchema.parse(base).toDay).toBe("2027-01-12"); // blank: one day
    expect(error({ toDay: "2027-02-11" })).toBeUndefined();
    expect(error({ toDay: "2027-02-12" })).toEqual(["One entry can last at most 31 days"]);
    expect(error({ toDay: "2027-01-11" })).toEqual(["The last day is before the first day"]);
    expect(error({ fromDay: "2027-02-30" })).toEqual(["Enter a real date"]);
    expect(error({ fromDay: "" })).toEqual(["First day is required"]);
    expect(error({ subjectId: "" })).toEqual(["Choose a subject"]);
    expect(error({ subjectId: "", kind: "test" })).toBeUndefined();
    expect(error({ batches: [] })).toEqual(["Choose who this is for"]);
  });
});

describe("from planned to real test", () => {
  it("makes one test only, and leaves no loose test behind", async () => {
    const w = await world();
    const id = await savePlanItem(w.admin, w.planned());
    const testId = await w.make(id);
    expect((await getPlanItem(w.admin, id))!.test).toMatchObject({ id: testId, status: "draft", area: "series" });
    await expect(w.make(id)).rejects.toThrow("already been made");
    await expect(linkPlanToTest(w.admin, id, testId)).rejects.toThrow("already been made");
    await expect(savePlanItem(w.admin, w.input(), id)).rejects.toThrow("stays a test");
    expect(await Test.countDocuments()).toBe(1);

    const other = await savePlanItem(w.admin, w.planned({ title: "Second" }));
    await expect(makePlannedTest(w.admin, other, async () => {
      const t = await createTest(w.details({ area: "series", batches: [w.s.batchId] }), w.admin);
      await PlanItem.updateOne({ _id: other }, { $set: { test: testId } }); // someone else was quicker
      return t;
    })).rejects.toThrow("already been made");
    expect(await Test.countDocuments()).toBe(1);
    const cls = await savePlanItem(w.admin, w.input());
    await expect(w.make(cls)).rejects.toThrow("Only a planned test");
  });

  it("is listed as next to make until it's made, only for those who can make it", async () => {
    const w = await world();
    const id = await savePlanItem(w.admin, w.planned());
    await savePlanItem(w.admin, w.planned({ title: "Past", fromDay: "2027-01-05", toDay: "2027-01-05" }));
    await savePlanItem(w.admin, w.planned({ title: "Chemistry", subjectId: w.ids.chem, fromDay: "2027-01-20", toDay: "2027-01-20" }));
    await savePlanItem(w.admin, w.input()); // classes
    await TeacherAssignment.create({ teacher: w.teacher.id, batch: w.s.batchId, subjects: [w.bio._id] });
    const titles = async (actor: typeof w.admin | typeof w.teacher, limit?: number) => (await testsToMake(actor, "2027-01-18", limit)).map((p) => p.title);
    expect(await titles(w.admin)).toEqual(["Cell test", "Chemistry"]);
    expect(await titles(w.admin, 1)).toEqual(["Cell test"]);
    expect(await titles(w.teacher)).toEqual(["Cell test"]);
    await w.make(id);
    expect(await titles(w.teacher)).toEqual([]);
  });

  it("is made by the test form", async () => {
    const w = await world();
    const form = (over: Record<string, string>) => {
      const fd = new FormData();
      for (const [k, v] of Object.entries({ title: "Made", area: "series", type: "chapter", durationMin: "60", maxAttempts: "1", showAnswers: "immediate", batches: w.s.batchId, windowStart: "2027-01-18T16:00", ...over })) fd.set(k, v);
      return fd;
    };
    const id = await savePlanItem(w.admin, w.planned());
    const r = await saveTestForm(w.admin, form({ plan: id }));
    const test = (await getPlanItem(w.admin, id))!.test!;
    expect(r).toEqual({ redirectTo: `/admin/tests/${test.id}?done=created` });
    expect(await saveTestForm(w.admin, form({ plan: id }))).toMatchObject({ state: { error: expect.stringContaining("already been made") } });
    // A teacher can't use a plan entry that isn't theirs.
    const other = await savePlanItem(w.admin, w.planned({ title: "Other" }));
    await TeacherAssignment.create({ teacher: w.teacher2.id, batch: w.s.batchId, subjects: [w.chem._id] });
    expect(await saveTestForm(w.teacher2, form({ plan: other }))).toMatchObject({ state: { error: expect.stringContaining("only entries of subjects you teach") } });
    expect(await Test.countDocuments()).toBe(1);
  });

  it("goes with its series, and keeps its subject from being deleted", async () => {
    const w = await world();
    await savePlanItem(w.admin, w.planned({ subjectId: w.ids.chem }));
    await expect(deleteSubject(w.ids.chem, w.admin)).rejects.toThrow("study plan");
    await Enrolment.deleteMany({ batch: w.s.batchId });
    await deleteTestSeries(w.s.id, w.admin);
    expect(await PlanItem.countDocuments()).toBe(0);
  });
});
