import mongoose from "mongoose";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { examWorld } from "../helpers/exams";
import { enrol, makeSeries, publishedTest } from "../helpers/series";
import { deleteTestSeries, getTestSeriesAdmin } from "@/lib/admin/catalog/test-series";
import { removeSchedulePage, saveSchedulePage, setSchedulePublic } from "@/lib/admin/catalog/series-schedule";
import { getTestSeries } from "@/lib/content/test-series";
import { Course, Enrolment, MediaImage, TeacherAssignment } from "@/lib/db/models";
import { listMySeries } from "@/lib/exams/my-series";
import { listStudentTests } from "@/lib/exams/views";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const picture = async (width = 60, height = 40) =>
  new File([new Uint8Array(await sharp({ create: { width, height, channels: 3, background: "#fff" } }).png().toBuffer())], "schedule.png", { type: "image/png" });
const pages = async (id: string) => (await getTestSeriesAdmin(id))!.schedule.images;

describe("the schedule of a test series", () => {
  it("adds, replaces and removes pages, and deletes images no longer used", async () => {
    const w = await examWorld();
    const { id } = await makeSeries(w);
    await saveSchedulePage(id, await picture(), w.admin);
    await saveSchedulePage(id, await picture(), w.admin);
    const [first, second] = await pages(id);
    expect(first).toMatch(/^\/media\/[a-f0-9]{24}-[a-f0-9]{24}$/); // not guessable
    await saveSchedulePage(id, await picture(), w.admin, first);
    const after = await pages(id);
    expect(after).toHaveLength(2);
    expect(after[0]).not.toBe(first);
    expect(after[1]).toBe(second);
    await expect(saveSchedulePage(id, await picture(), w.admin, first)).rejects.toThrow(/already changed/);
    await removeSchedulePage(id, second, w.admin);
    await expect(removeSchedulePage(id, second, w.admin)).rejects.toThrow(/already removed/);
    expect(await pages(id)).toEqual([after[0]]);
    expect(await MediaImage.countDocuments()).toBe(1);
    expect((await getTestSeriesAdmin(id))!.schedule.updatedAt).not.toBeNull();
  });

  it("holds at most four pages, even with uploads at the same time", async () => {
    const w = await examWorld();
    const { id } = await makeSeries(w);
    const file = await picture();
    const done = await Promise.allSettled(Array.from({ length: 6 }, () => saveSchedulePage(id, file, w.admin)));
    expect(done.filter((d) => d.status === "fulfilled")).toHaveLength(4);
    expect(await pages(id)).toHaveLength(4);
    expect(await MediaImage.countDocuments()).toBe(4);
  });

  it("keeps wide schedules readable", async () => {
    const w = await examWorld();
    const { id } = await makeSeries(w);
    await saveSchedulePage(id, await picture(3000, 1500), w.admin);
    expect(await MediaImage.findOne().lean()).toMatchObject({ width: 2400, height: 1200 });
  });

  it("lets an assigned teacher change it, and refuses the others", async () => {
    const w = await examWorld();
    const { id, batchId } = await makeSeries(w);
    await expect(saveSchedulePage(id, await picture(), w.teacher)).rejects.toThrow();
    await TeacherAssignment.create({ teacher: w.teacher.id, batch: batchId, subjects: [] });
    await saveSchedulePage(id, await picture(), w.teacher);
    const [page] = await pages(id);
    await expect(removeSchedulePage(id, page, w.teacher2)).rejects.toThrow();
    await expect(setSchedulePublic(id, false, w.teacher2)).rejects.toThrow();
    await saveSchedulePage(w.course._id.toString(), await picture(), w.admin); // courses can have one too
    expect((await Course.findById(w.course._id).lean())!.schedule!.images).toHaveLength(1);
    expect(await pages(id)).toEqual([page]);
    expect(await MediaImage.countDocuments()).toBe(2);
  });

  it("is on the website unless hidden, and always on the student's dashboard", async () => {
    const w = await examWorld();
    const { id } = await makeSeries(w, { includedIn: [w.course._id.toString()] });
    expect((await getTestSeries("pau-test-series"))!.schedule).toBeNull();
    await saveSchedulePage(id, await picture(), w.admin);
    expect((await getTestSeries("pau-test-series"))!.schedule!.images).toHaveLength(1);
    await setSchedulePublic(id, false, w.admin);
    expect((await getTestSeries("pau-test-series"))!.schedule).toBeNull();
    expect((await listMySeries(w.student.id))[0].schedule.images).toHaveLength(1);
  });

  it("survives editing the series, and goes with it when deleted", async () => {
    const w = await examWorld();
    const { id, input } = await makeSeries(w);
    await saveSchedulePage(id, await picture(), w.admin);
    const { updateTestSeries } = await import("@/lib/admin/catalog/test-series");
    await updateTestSeries(id, { ...input, title: "New name" }, w.admin);
    expect(await pages(id)).toHaveLength(1);
    await deleteTestSeries(id, w.admin);
    expect(await MediaImage.countDocuments()).toBe(0);
  });
});

describe("the series a student has", () => {
  it("lists included and separately taken series, each with its own end", async () => {
    const w = await examWorld();
    const a = await makeSeries(w, { includedIn: [w.course._id.toString()] });
    const b = await makeSeries(w, { title: "PPMET Test Series" });
    await makeSeries(w, { title: "Not mine" });
    await enrol(w.student.id, b.id, b.batchId, 200);
    const mine = await listMySeries(w.student.id);
    expect(mine.map((s) => [s.title, s.includedIn])).toEqual([["PAU Test Series", "Crash"], ["PPMET Test Series", null]]);
    // Taken on its own for longer than the course lasts: shows the later end.
    await enrol(w.student.id, a.id, a.batchId, 5000);
    expect((await listMySeries(w.student.id))[0].includedIn).toBeNull();
    await Enrolment.updateMany({ student: w.student.id }, { $set: { status: "suspended" } });
    expect(await listMySeries(w.student.id)).toEqual([]);
  });

  it("marks each test with its side and kind, for the Tests page", async () => {
    const w = await examWorld();
    const s = await makeSeries(w, { includedIn: [w.course._id.toString()] });
    await publishedTest(w, { title: "Full", area: "series", type: "mock", batches: [s.batchId] });
    await publishedTest(w, { title: "Class", type: "topic" });
    await mongoose.connection.db!.collection("tests").updateOne({ title: "Class" }, { $unset: { area: 1 } }); // made before series existed
    const rows = await listStudentTests(w.student.id);
    expect(rows.map((r) => [r.title, r.area, r.typeGroup]).sort()).toEqual([["Class", "course", "chapter"], ["Full", "series", "full"]]);
    expect(rows.find((r) => r.title === "Full")!.batches).toEqual([s.batchId]);
    expect(await Course.countDocuments({ schedule: { $exists: true } })).toBe(0); // no empty schedules saved
  });
});
