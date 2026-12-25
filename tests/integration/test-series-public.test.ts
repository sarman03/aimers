import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { examWorld } from "../helpers/exams";
import { enrol, makeSeries, publishedTest } from "../helpers/series";
import { Course, EmailQueue, Enrolment, ExamCategory, SiteContent } from "@/lib/db/models";
import { getCourse, listCourses } from "@/lib/content/catalog";
import { getTestSeries, listEnrolChoices, listTestSeries } from "@/lib/content/test-series";
import { getEnrolView, listRequestsAdmin, recordEnrolmentRequest } from "@/lib/enrolments/requests";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const DAY = 86_400_000;

async function student() {
  const { insertedId } = await mongoose.connection.db!.collection("users").insertOne({ name: "Vani", email: "vani@x.com", role: "student", mobile: "9812345678" });
  return insertedId.toString();
}

describe("series on the website", () => {
  it("shows published series and their open tests, without any questions", async () => {
    const w = await examWorld();
    const s = await makeSeries(w, { includedIn: [w.course._id.toString()] });
    await makeSeries(w, { title: "Hidden Series", isPublished: false });
    const base = { area: "series" as const, batches: [s.batchId] };
    await publishedTest(w, { ...base, title: "Full 1", type: "mock", windowStart: new Date(Date.now() + 5 * DAY).toISOString().slice(0, 16) });
    await publishedTest(w, { ...base, title: "Cells", type: "chapter", isFree: true });
    await publishedTest(w, { title: "Course only" });
    const list = await listTestSeries();
    expect(list).toMatchObject([{ title: "PAU Test Series", testCount: 2, includedIn: [{ title: "Crash" }] }]);
    const d = await getTestSeries("pau-test-series");
    expect(d!.groups.map((g) => [g.title, g.tests.map((t) => t.title)])).toEqual([["Full-length tests", ["Full 1"]], ["Chapter and topic tests", ["Cells"]]]);
    expect(d!.groups[0].tests[0]).toMatchObject({ questions: 1, durationMin: 30, isFree: false, opensAt: expect.any(String) });
    expect(JSON.stringify(d)).not.toMatch(/correctOptionId|snapshot|options/);
    expect(await getTestSeries("hidden-series")).toBeNull();
  });

  it("leaves out tests whose window has ended", async () => {
    const w = await examWorld();
    const s = await makeSeries(w);
    const id = await publishedTest(w, { area: "series", batches: [s.batchId] });
    await mongoose.connection.db!.collection("tests").updateOne({ _id: new mongoose.Types.ObjectId(id) }, { $set: { windowEnd: new Date(Date.now() - DAY) } });
    expect((await listTestSeries())[0].testCount).toBe(0);
  });

  it("keeps series out of the course lists, and offers both at sign-up", async () => {
    const w = await examWorld();
    const s = await makeSeries(w, { includedIn: [w.course._id.toString()] });
    expect((await listCourses()).map((c) => c.title)).toEqual(["Crash"]);
    expect(await getCourse("pau-test-series")).toBeNull();
    expect(await listEnrolChoices()).toMatchObject([{ title: "Crash", isSeries: false }, { title: "PAU Test Series", isSeries: true }]);
    expect((await listTestSeries({ courseId: w.course._id.toString() })).map((x) => x.id)).toEqual([s.id]);
    expect(await listTestSeries({ courseId: s.id })).toEqual([]);
    expect(await listTestSeries({ categorySlug: "other" })).toEqual([]);
  });

  it("does not name a hidden course as including the series", async () => {
    const w = await examWorld();
    await makeSeries(w, { includedIn: [w.course._id.toString()] });
    await Course.updateOne({ _id: w.course._id }, { $set: { isPublished: false } });
    expect((await listTestSeries())[0].includedIn).toEqual([]);
    const hidden = await ExamCategory.create({ name: "Hidden exam", shortName: "Hidden", slug: "hidden-exam", isPublished: false });
    await Course.updateOne({ _id: w.course._id }, { $set: { isPublished: true, examCategory: hidden._id } });
    expect((await listTestSeries())[0].includedIn).toEqual([]);
  });
});

describe("enrolling in a series", () => {
  it("says test series only in the message, with no batch", async () => {
    const w = await examWorld();
    await makeSeries(w);
    const v = (await getEnrolView("pau-test-series", await student()))!;
    expect(v).toMatchObject({ course: { isSeries: true }, batch: null, includedIn: null, activeEnrolmentId: null });
    expect(v.message).toMatch(/^Hello Aimers, I want to enrol in PAU Test Series \(test series only\)\./);
  });

  it("tells a course student they already have it, until the course is close to ending", async () => {
    const w = await examWorld();
    await makeSeries(w, { includedIn: [w.course._id.toString()] });
    const id = await student();
    await enrol(id, w.course._id.toString(), w.a._id.toString(), 100);
    expect((await getEnrolView("pau-test-series", id))!.includedIn).toBe("Crash");
    await Enrolment.updateOne({ student: id }, { $set: { validUntil: new Date(Date.now() + 3 * DAY) } });
    expect((await getEnrolView("pau-test-series", id))!.includedIn).toBeNull();
    await Enrolment.updateOne({ student: id }, { $set: { validUntil: new Date(Date.now() + 100 * DAY), status: "suspended" } });
    expect((await getEnrolView("pau-test-series", id))!.includedIn).toBeNull();
  });

  it("labels the request for the team", async () => {
    const w = await examWorld();
    const s = await makeSeries(w);
    await SiteContent.create({ key: "contact", data: { email: "team@x.com" } });
    await recordEnrolmentRequest(await student(), s.id);
    expect((await listRequestsAdmin({ status: "new" })).rows[0].course).toMatchObject({ title: "PAU Test Series", isSeries: true });
    expect((await EmailQueue.findOne({ kind: "team_enrolment" }).lean())!.text).toContain("Test series only: PAU Test Series");
  });
});
