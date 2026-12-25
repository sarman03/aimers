import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { examWorld } from "../helpers/exams";
import { enrol, makeSeries, publishedTest } from "../helpers/series";
import { Course, Enrolment, Lecture, LiveClass, Material } from "@/lib/db/models";
import { listStudentAnnouncements } from "@/lib/dashboard/announcements";
import { canWatch } from "@/lib/lectures/access";
import { canDownload } from "@/lib/materials/access";
import { listLecturesForStudent } from "@/lib/lectures/access";
import { activeBatchIds, listClassesForBatches } from "@/lib/classes/student";
import { studentIdsForTestBatches, testBatchIds } from "@/lib/exams/access";
import { AttemptError, startAttempt } from "@/lib/exams/attempts";
import { notifyTestPublished } from "@/lib/exams/notify";
import { listStudentTests, testIntro, testResultsForStaff } from "@/lib/exams/views";
import { batchReport, reportBatches } from "@/lib/reports/batch";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const code = (p: Promise<unknown>) => p.then(() => "ok", (e: AttemptError) => e.code);
const titles = async (student: string) => (await listStudentTests(student)).map((t) => t.title).sort();

/** `w.student` has the course; `buyer` has only the series; `stranger` has only another series. */
async function world() {
  const w = await examWorld();
  const users = mongoose.connection.db!.collection("users");
  const person = async (email: string) => (await users.insertOne({ email, name: email.split("@")[0], role: "student" })).insertedId.toString();
  const buyer = await person("buyer@x.com");
  const stranger = await person("stranger@x.com");
  const series = await makeSeries(w, { includedIn: [w.course._id.toString()] });
  const other = await makeSeries(w, { title: "PPMET Test Series" });
  await enrol(buyer, series.id, series.batchId);
  await enrol(stranger, other.id, other.batchId);
  const seriesTest = await publishedTest(w, { title: "Full test 1", area: "series", type: "mock", batches: [series.batchId] });
  const classTest = await publishedTest(w, { title: "Cell class test" });
  return { w, buyer, stranger, series, other, seriesTest, classTest };
}

describe("who gets a test", () => {
  it("gives a series buyer the series tests only, and a course student both", async () => {
    const { w, buyer, stranger, seriesTest, classTest } = await world();
    expect(await titles(buyer)).toEqual(["Full test 1"]);
    expect(await titles(w.student.id)).toEqual(["Cell class test", "Full test 1"]);
    expect(await titles(stranger)).toEqual([]);

    expect(await code(startAttempt(buyer, seriesTest))).toBe("ok");
    expect(await code(startAttempt(buyer, classTest))).toBe("forbidden");
    expect(await code(startAttempt(w.student.id, seriesTest))).toBe("ok");
    expect(await code(startAttempt(stranger, seriesTest))).toBe("forbidden");
    expect(await testIntro(stranger, seriesTest)).toBeNull();
  });

  it("ends the included series with the course, and never touches a series bought on its own", async () => {
    const { w, buyer, seriesTest } = await world();
    for (const change of [{ status: "suspended" }, { status: "refunded" }, { status: "active", validUntil: new Date(Date.now() - 1000) }]) {
      await Enrolment.updateOne({ student: w.student.id }, { $set: change });
      expect(await code(startAttempt(w.student.id, seriesTest))).toBe("forbidden");
      expect(await titles(w.student.id)).toEqual([]);
    }
    expect(await code(startAttempt(buyer, seriesTest))).toBe("ok");
  });

  it("follows changes to which courses include it straight away", async () => {
    const { w, series, seriesTest } = await world();
    await Course.updateOne({ _id: series.id }, { $set: { includedIn: [] } });
    expect(await code(startAttempt(w.student.id, seriesTest))).toBe("forbidden");
    await Course.updateOne({ _id: series.id }, { $set: { includedIn: [w.course._id] } });
    expect(await code(startAttempt(w.student.id, seriesTest))).toBe("ok");
  });

  it("counts someone with both the course and the series once", async () => {
    const { w, series, buyer } = await world();
    await enrol(w.student.id, series.id, series.batchId);
    expect((await testBatchIds(w.student.id)).map(String).filter((b) => b === series.batchId)).toHaveLength(1);
    const batch = [new mongoose.Types.ObjectId(series.batchId)];
    // w.other is in the course's other batch, so the series is included for them too.
    expect((await studentIdsForTestBatches(batch)).map(String).sort()).toEqual([buyer, w.student.id, w.other.id].sort());
    expect(await notifyTestPublished({ _id: new mongoose.Types.ObjectId(), title: "T", batches: batch, isFree: false, durationMin: 30 })).toBe(3);
  });
});

describe("a series gives tests only", () => {
  it("keeps course classes, recordings and study material closed to a series buyer", async () => {
    const { w, buyer } = await world();
    const by = new mongoose.Types.ObjectId(w.admin.id);
    const cls = { title: "Live", batches: [w.a._id], subject: w.bio._id, startAt: new Date(Date.now() + 3_600_000), durationMin: 60, meetingUrl: "https://meet.google.com/abc-defg-hij" };
    await LiveClass.create(cls);
    const lecture = await Lecture.create({ title: "L", batches: [w.a._id], subject: w.bio._id, videoKey: "k", videoName: "l.mp4", videoSize: 1, uploadedBy: by });
    const material = await Material.create({ title: "M", type: "notes", batches: [w.a._id], subject: w.bio._id, fileKey: "f", fileName: "m.pdf", fileSize: 1, uploadedBy: by });
    const user = { id: buyer, role: "student" as const };
    expect(await listClassesForBatches(await activeBatchIds(buyer), "upcoming")).toEqual([]);
    expect(await canWatch(user, lecture._id.toString())).toMatchObject({ ok: false });
    expect(await canDownload(user, material._id.toString())).toMatchObject({ ok: false });
    expect((await listLecturesForStudent(buyer)).items).toEqual([]);
    // The course student still has all of it.
    expect(await canWatch({ id: w.student.id, role: "student" }, lecture._id.toString())).toMatchObject({ ok: true });
  });
});

describe("staff views", () => {
  it("shows course students in the series report and results", async () => {
    const { w, buyer, series, seriesTest } = await world();
    await startAttempt(buyer, seriesTest);
    await startAttempt(w.student.id, seriesTest);
    const row = (await reportBatches(w.admin)).find((b) => b.id === series.batchId)!;
    expect(row).toMatchObject({ label: "PAU Test Series", students: 3, tests: 1 });
    const report = (await batchReport(w.admin, series.batchId, { lastN: 3, below: 40 }))!;
    expect(report.students.map((s) => [s.name, s.status]).sort()).toEqual([["Om", "Active"], ["Sia", "Active"], ["buyer", "Active"]]);
    const results = (await testResultsForStaff(w.admin, seriesTest))!;
    expect(results.test.area).toBe("series");
    expect(Object.fromEntries(results.rows.map((r) => [r.student, r.batch]))).toEqual({ buyer: "PAU Test Series", Sia: "Crash: Morning" });
  });

  it("sends a series announcement to course students too", async () => {
    const { w, buyer, stranger, series } = await world();
    await mongoose.connection.db!.collection("announcements").insertOne({ title: "Schedule", audience: "batches", batches: [new mongoose.Types.ObjectId(series.batchId)], publishAt: new Date(Date.now() - 1000), expiresAt: null });
    const seen = async (id: string) => (await listStudentAnnouncements(id)).map((a) => a.title);
    expect(await seen(buyer)).toEqual(["Schedule"]);
    expect(await seen(w.student.id)).toEqual(["Schedule"]);
    expect(await seen(stranger)).toEqual([]);
  });
});
