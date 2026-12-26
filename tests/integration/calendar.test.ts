import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { examWorld } from "../helpers/exams";
import { calendarItem, calendarItems, calendarOptions } from "@/lib/calendar/items";
import { parseCalendar, rangeFor, type CalendarFilters } from "@/lib/calendar/range";
import { makePlannedTest, savePlanItem } from "@/lib/plan/plan";
import { addDays } from "@/lib/calendar/range";
import { toDateInput } from "@/lib/admin/dates";
import { Attempt, Course, Batch, Enrolment, Faculty, LiveClass, Test } from "@/lib/db/models";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const now = new Date();
const none: CalendarFilters = parseCalendar({}, { now, phone: false });
const DAY = 86_400_000;
const range = { from: new Date(now.getTime() - DAY), to: new Date(now.getTime() + 7 * DAY) };
const titles = (l: { title: string }[]) => l.map((x) => x.title).sort();

/** Tara (teacher) works with batch a; Sia (student) is in a, Om in b. */
async function world() {
  const w = await examWorld();
  const tara = await Faculty.create({ name: "Tara Kaur", slug: "tara" });
  await mongoose.connection.db!.collection("users").updateOne({ _id: new mongoose.Types.ObjectId(w.teacher.id) }, { $set: { faculty: tara._id } });
  const cls = (title: string, over: Record<string, unknown> = {}) =>
    LiveClass.create({ title, batches: [w.a._id], subject: w.bio._id, startAt: new Date(now.getTime() + DAY), durationMin: 60, meetingUrl: "https://meet.google.com/abc-defg-hij", ...over });
  const test = (title: string, over: Record<string, unknown> = {}) =>
    Test.create({ title, batches: [w.a._id], durationMin: 30, status: "published", windowStart: new Date(now.getTime() + DAY), windowEnd: new Date(now.getTime() + 2 * DAY), createdBy: w.admin.id, ...over });
  return { ...w, tara, cls, test };
}
type World = Awaited<ReturnType<typeof world>>;
const see = async (user: World["admin"] | World["teacher"] | World["student"], f: Partial<CalendarFilters> = {}) => {
  const d = await calendarItems(user, range, { ...none, ...f }, now);
  return { classes: titles(d.classes), tests: titles(d.tests), undated: titles(d.undated), raw: d };
};

describe("who sees which classes", () => {
  async function classes(w: World) {
    await w.cls("mine", { teacher: w.tara._id });
    await w.cls("batch b", { batches: [w.b._id] });
    await w.cls("taught elsewhere", { batches: [w.b._id], teacher: w.tara._id });
    await w.cls("cancelled", { status: "cancelled" });
    await w.cls("pending", { approval: "pending", createdBy: w.teacher.id });
    await w.cls("declined own", { approval: "declined", createdBy: w.teacher.id });
    await w.cls("declined other", { approval: "declined", createdBy: w.teacher2.id });
    await w.cls("next month", { startAt: new Date(now.getTime() + 30 * DAY) });
  }
  it("admin: everything but declined, which 'all' adds", async () => {
    const w = await world();
    await classes(w);
    expect((await see(w.admin)).classes).toEqual(["batch b", "cancelled", "mine", "pending", "taught elsewhere"]);
    expect((await see(w.admin, { status: "all" })).classes).toHaveLength(7);
    expect((await see(w.admin, { status: "pending" })).classes).toEqual(["pending"]);
    expect((await see(w.admin, { status: "cancelled" })).classes).toEqual(["cancelled"]);
    expect((await see(w.admin, { status: "scheduled" })).classes).toEqual(["batch b", "mine", "taught elsewhere"]);
  });
  it("teacher: taught by them or for their batches, and only their own declined requests", async () => {
    const w = await world();
    await classes(w);
    const d = await see(w.teacher);
    expect(d.classes).toEqual(["cancelled", "declined own", "mine", "pending", "taught elsewhere"]);
    expect(d.raw.classes.filter((c) => c.mine).map((c) => c.title).sort()).toEqual(["declined own", "pending"]);
    expect((await see(w.teacher, { mine: true })).classes).toEqual(["mine", "taught elsewhere"]);
    expect((await see(w.teacher2)).classes).toEqual(["declined other"]);
  });
  it("student: approved classes of batches they're enrolled in now, and never a meeting link", async () => {
    const w = await world();
    await classes(w);
    const d = await see(w.student);
    expect(d.classes).toEqual(["cancelled", "mine"]);
    expect(JSON.stringify(d.raw)).not.toContain("meet.google.com");
    expect(JSON.stringify((await see(w.admin)).raw)).not.toContain("meet.google.com");
    await Enrolment.updateMany({ student: w.student.id }, { $set: { validUntil: new Date(now.getTime() - 1000) } });
    expect((await see(w.student)).classes).toEqual([]);
  });
  it("filters can't widen what a student or teacher sees", async () => {
    const w = await world();
    await classes(w);
    expect((await see(w.student, { batch: w.b._id.toString(), status: "all" })).classes).toEqual(["cancelled", "mine"]);
    expect((await see(w.teacher, { batch: w.b._id.toString(), status: "all" })).classes).toEqual(["taught elsewhere"]);
  });
});

describe("who sees which tests", () => {
  it("follows the Tests pages, and lists tests without dates apart", async () => {
    const w = await world();
    await w.test("open");
    await w.test("draft", { status: "draft" });
    await w.test("batch b", { batches: [w.b._id] });
    await w.test("free", { batches: [], isFree: true });
    await w.test("spans", { windowStart: new Date(now.getTime() - 20 * DAY), windowEnd: new Date(now.getTime() + 20 * DAY) });
    await w.test("only closes", { windowStart: null });
    await w.test("only opened", { windowStart: new Date(now.getTime() - 10 * DAY), windowEnd: null });
    await w.test("any time", { windowStart: null, windowEnd: null });
    await w.test("own", { batches: [], createdBy: w.teacher.id, status: "draft" });
    expect((await see(w.student)).tests).toEqual(["free", "only closes", "open", "spans"]);
    expect((await see(w.student)).undated).toEqual(["any time"]);
    expect((await see(w.teacher)).tests).toEqual(["draft", "only closes", "open", "own", "spans"]);
    expect((await see(w.admin)).tests).toEqual(["batch b", "draft", "free", "only closes", "open", "own", "spans"]);
    expect((await see(w.admin, { teacher: w.tara._id.toString() })).tests).toEqual(["own"]);
    expect((await see(w.admin, { teacher: "none" })).tests).not.toContain("own");
    expect((await see(w.admin, { status: "pending" })).tests).toEqual([]);
    expect((await see(w.admin, { kind: "class" })).tests).toEqual([]);
  });
});

describe("admin filters", () => {
  it("narrow by teacher, course, batch, subject and kind", async () => {
    const w = await world();
    const course = await Course.create({ title: "Other", slug: "other", examCategory: w.exam._id, price: 1 });
    const other = await Batch.create({ course: course._id, name: "New", startDate: now });
    await w.cls("tara bio", { teacher: w.tara._id });
    await w.cls("chem b", { batches: [w.b._id], subject: w.chem._id });
    await w.cls("other course", { batches: [other._id] });
    const q = await w.q();
    await w.test("bio draft", { status: "draft", sections: [{ key: "s", name: "S", questions: [{ key: "q", questionId: q }] }] });
    expect((await see(w.admin, { teacher: w.tara._id.toString() })).classes).toEqual(["tara bio"]);
    expect((await see(w.admin, { teacher: "none" })).classes).toEqual(["chem b", "other course"]);
    expect((await see(w.admin, { course: course._id.toString() })).classes).toEqual(["other course"]);
    expect((await see(w.admin, { batch: w.b._id.toString() })).classes).toEqual(["chem b"]);
    expect((await see(w.admin, { subject: w.chem._id.toString() }))).toMatchObject({ classes: ["chem b"], tests: [] });
    expect((await see(w.admin, { subject: w.bio._id.toString() })).tests).toEqual(["bio draft"]);
    expect((await see(w.admin, { kind: "test" })).classes).toEqual([]);
  });
  it("offers each role only its own choices", async () => {
    const w = await world();
    const [a, t, s] = await Promise.all([calendarOptions(w.admin), calendarOptions(w.teacher), calendarOptions(w.student)]);
    expect([a.teachers.length, a.courses.length, a.batches.length]).toEqual([1, 1, 2]);
    expect([t.teachers.length, t.courses.length, t.batches.map((b) => b.label)]).toEqual([0, 0, ["Crash: Morning"]]);
    expect(s.batches).toEqual([]);
  });
});

describe("opening one item", () => {
  it("applies the same rules as the calendar", async () => {
    const w = await world();
    const mine = await w.cls("mine");
    const b = await w.cls("b", { batches: [w.b._id] });
    const pending = await w.cls("pending", { approval: "pending", createdBy: w.teacher.id });
    const draft = await w.test("draft", { status: "draft" });
    expect(await calendarItem(w.student, `class:${mine._id}`)).toMatchObject({ kind: "class", title: "mine", myMark: null });
    for (const ref of [`class:${b._id}`, `class:${pending._id}`, `test:${draft._id}`, `class:${new mongoose.Types.ObjectId()}`, "class:x", `x:${mine._id}`]) expect(await calendarItem(w.student, ref), ref).toBeNull();
    expect(await calendarItem(w.teacher, `class:${pending._id}`)).toMatchObject({ mine: true });
    expect(await calendarItem(w.admin, `test:${draft._id}`)).toMatchObject({ kind: "test", status: "draft" });
  });
  it("links a student to their finished attempt", async () => {
    const w = await world();
    const t = await w.test("open");
    expect(await calendarItem(w.student, `test:${t._id}`)).toMatchObject({ resultId: null });
    const { insertedId } = await Attempt.collection.insertOne({ student: new mongoose.Types.ObjectId(w.student.id), test: t._id, attemptNo: 1, status: "submitted" } as never);
    expect(await calendarItem(w.student, `test:${t._id}`)).toMatchObject({ resultId: String(insertedId) });
  });
});

it("a month never asks for more than 42 days", () => expect(rangeFor("month", "2027-05-01").days.length).toBeLessThanOrEqual(42));

describe("the study plan on the calendar", () => {
  it("shows each person their own entries as whole days, and filters them", async () => {
    const w = await world();
    const today = toDateInput(now);
    const item = (title: string, over: object = {}) => savePlanItem(w.admin, { kind: "classes", unit: "", title, syllabus: "", subjectId: w.bio._id.toString(), fromDay: addDays(today, -3), toDay: addDays(today, 2), batches: [w.a._id.toString()], ...over });
    const cell = await item("Cell");
    await item("Atoms", { subjectId: w.chem._id.toString() });
    await item("Evening", { batches: [w.b._id.toString()] });
    await item("Later", { fromDay: addDays(today, 20), toDay: addDays(today, 21) });
    const testItem = await item("Cell test", { kind: "test", fromDay: addDays(today, 3), toDay: addDays(today, 3) });
    const plan = async (user: Parameters<typeof see>[0], f: Partial<CalendarFilters> = {}) => titles((await see(user, f)).raw.plan);
    expect(await plan(w.admin)).toEqual(["Atoms", "Cell", "Cell test", "Evening"]);
    expect(await plan(w.teacher)).toEqual(["Atoms", "Cell", "Cell test"]);
    expect(await plan(w.teacher, { mine: true })).toEqual(["Cell", "Cell test"]); // Atoms is Chemistry
    expect(await plan(w.student)).toEqual(["Atoms", "Cell", "Cell test"]);
    expect(await plan(w.other)).toEqual(["Evening"]);
    expect(await plan(w.admin, { kind: "test" })).toEqual(["Cell test"]);
    expect(await plan(w.admin, { kind: "class" })).toEqual([]);
    expect(await plan(w.admin, { teacher: w.tara._id.toString() })).toEqual([]);
    expect(await plan(w.student, { subject: w.chem._id.toString(), kind: "plan" })).toEqual(["Atoms"]);
    expect(await calendarItem(w.student, `plan:${cell}`, now)).toMatchObject({ kind: "plan", title: "Cell", entry: { canEdit: false } });
    expect(await calendarItem(w.teacher, `plan:${cell}`, now)).toMatchObject({ entry: { canEdit: true } });
    expect(await calendarItem(w.other, `plan:${cell}`, now)).toBeNull();
    // The real test takes the planned one's place.
    await makePlannedTest(w.admin, testItem, async () => (await w.test("Real test"))._id.toString());
    const d = await see(w.student);
    expect([d.tests, titles(d.raw.plan)]).toEqual([["Real test"], ["Atoms", "Cell"]]);
    expect(await calendarItem(w.student, `plan:${testItem}`, now)).toBeNull();
  });
});
