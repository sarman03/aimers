import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { examWorld } from "../helpers/exams";
import { makeSeries, publishedTest } from "../helpers/series";
import { setSchedulePublic } from "@/lib/admin/catalog/series-schedule";
import { publicSchedule, studentSchedule } from "@/lib/content/schedule";
import { linkPlanToTest, savePlanItem } from "@/lib/plan/plan";
import type { PlanItemInput } from "@/lib/plan/schema";
import { Batch, Faculty, LiveClass } from "@/lib/db/models";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const LINK = "https://meet.google.com/abc-defg-hij";

async function world() {
  const w = await examWorld();
  const shown = await Faculty.create({ name: "Armaan", slug: "armaan", title: "T", isPublished: true });
  const hidden = await Faculty.create({ name: "Not public", slug: "np", title: "T", isPublished: false });
  const cls = (over: Record<string, unknown> = {}) =>
    LiveClass.create({ title: "Cells", batches: [w.a._id], subject: w.bio._id, teacher: shown._id, startAt: new Date("2027-01-12T20:00:00Z"), durationMin: 60, meetingUrl: LINK, notes: "Private note", ...over });
  const id = w.course._id.toString();
  return { ...w, id, hidden, cls, titles: async (course = id) => (await publicSchedule(course)).entries.map((e) => e.title) };
}

describe("the schedule on the website", () => {
  it("lists classes and dated tests in order, in India time, without the link or the note", async () => {
    const w = await world();
    await publishedTest(w, { title: "Cell test", windowStart: "2027-01-10T09:00", windowEnd: "2027-01-11T09:00" });
    await publishedTest(w, { title: "Any time test" });
    await w.cls();
    const { entries } = await publicSchedule(w.id);
    expect(entries).toEqual([
      { kind: "test", day: "2027-01-10", toDay: "2027-01-10", time: "9:00 am", title: "Cell test", label: "Chapter test", subject: "", unit: null, syllabus: "", teacher: "", batch: "Morning" },
      { kind: "class", day: "2027-01-13", toDay: "2027-01-13", time: "1:30 am", title: "Cells", label: "", subject: "Biology", unit: null, syllabus: "", teacher: "Armaan", batch: "Morning" }, // already the 13th in India
    ]);
    expect(JSON.stringify(entries)).not.toMatch(/meet\.google|Private note/);
  });

  it("leaves out waiting, declined and cancelled classes, drafts, closed batches and unpublished teachers' names", async () => {
    const w = await world();
    await w.cls({ title: "Waiting", approval: "pending" });
    await w.cls({ title: "Declined", approval: "declined" });
    await w.cls({ title: "Cancelled", status: "cancelled" });
    await w.cls({ title: "Evening", batches: [w.b._id] });
    await w.cls({ title: "Moved", status: "rescheduled", teacher: w.hidden._id });
    expect((await w.titles()).sort()).toEqual(["Evening", "Moved"]);
    await Batch.updateOne({ _id: w.b._id }, { $set: { isOpenForEnrolment: false } });
    expect((await publicSchedule(w.id)).entries).toMatchObject([{ title: "Moved", teacher: "", batch: "" }]); // one open batch: no need to name it
  });

  it("shows a series' dated tests, and nothing at all once hidden", async () => {
    const w = await world();
    const s = await makeSeries(w);
    await publishedTest(w, { title: "Mock 1", area: "series", batches: [s.batchId], windowStart: "2027-02-01T10:00", windowEnd: null });
    await w.cls();
    expect(await w.titles(s.id)).toEqual(["Mock 1"]);
    await setSchedulePublic(s.id, false, w.admin);
    expect(await w.titles(s.id)).toEqual([]);
    await setSchedulePublic(w.id, false, w.teacher); // teachers may change their own courses
    expect(await w.titles()).toEqual([]);
    await expect(setSchedulePublic(w.id, true, w.teacher2)).rejects.toThrow();
  });

  it("adds the study plan, with the tests of included series, and nothing of a series the website hides", async () => {
    const w = await world();
    const s = await makeSeries(w, { includedIn: [w.id] });
    const item = (over: Partial<PlanItemInput>): PlanItemInput => ({ kind: "classes", unit: "Cell", title: "Cell", syllabus: "", subjectId: w.bio._id.toString(), fromDay: "2027-01-12", toDay: "2027-01-15", batches: [w.a._id.toString()], ...over });
    await savePlanItem(w.admin, item({}));
    const planned = await savePlanItem(w.admin, item({ kind: "test", title: "Biology test 1", syllabus: "Chapter 1", fromDay: "2027-01-18", toDay: "2027-01-18", batches: [s.batchId] }));
    expect((await publicSchedule(w.id)).entries).toMatchObject([
      { kind: "classes", title: "Cell", day: "2027-01-12", toDay: "2027-01-15", time: "", label: "Classes", subject: "Biology", unit: "Cell", batch: "Morning" },
      { kind: "test", title: "Biology test 1", day: "2027-01-18", time: "", label: "Test", syllabus: "Chapter 1", unit: "Cell", batch: "" },
    ]);
    expect(await w.titles(s.id)).toEqual(["Biology test 1"]); // tests only

    // Once published, the real title, day and time take its place, still in the same unit, and only once.
    const testId = await publishedTest(w, { title: "Biology test 1 (Cell)", area: "series", batches: [s.batchId], windowStart: "2027-01-19T16:00" });
    await linkPlanToTest(w.admin, planned, testId);
    for (const id of [w.id, s.id]) {
      expect((await publicSchedule(id)).entries.filter((e) => e.kind === "test")).toMatchObject([{ title: "Biology test 1 (Cell)", day: "2027-01-19", time: "4:00 pm", label: "Chapter test", unit: "Cell", subject: "Biology" }]);
    }
    await setSchedulePublic(s.id, false, w.admin);
    expect(await w.titles()).toEqual(["Cell"]);
    // Students who have it still see it.
    const mine = await studentSchedule({ course: w.id, batch: w.a._id, isSeries: false });
    expect(mine.entries.map((e) => e.title)).toEqual(["Cell", "Biology test 1 (Cell)"]);
    expect((await studentSchedule({ course: w.id, batch: w.b._id, isSeries: false })).entries.map((e) => e.title)).toEqual(["Biology test 1 (Cell)"]);
    expect((await studentSchedule({ course: s.id, batch: s.batchId, isSeries: true })).entries).toHaveLength(1);
  });
});
