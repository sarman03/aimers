import { LIFETIME } from "@/lib/access-end";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { examWorld } from "../helpers/exams";
import { enrol, makeSeries, publishedTest } from "../helpers/series";
import { Batch, Course, Enrolment, Payment, TeacherAssignment, Test } from "@/lib/db/models";
import { accessOptions } from "@/lib/admin/catalog/access";
import { deleteCourse, getCourseAdmin, listCoursesAdmin } from "@/lib/admin/catalog/courses";
import { listTestSeries } from "@/lib/content/test-series";
import { deleteTestSeries, getTestSeriesAdmin, listTestSeriesAdmin, listTestSeriesForStaff, updateTestSeries } from "@/lib/admin/catalog/test-series";
import { classFormOptions, createClass } from "@/lib/admin/classes/classes";
import { recordOfflinePayment } from "@/lib/admin/payments/payments";
import { grantAccess } from "@/lib/admin/students/students";
import { assignmentOptions, saveAssignment } from "@/lib/admin/teachers/teachers";
import { startCheckout } from "@/lib/payments/checkout";
import { requestClass, teacherClassOptions } from "@/lib/classes/requests";
import { createTest, duplicateTest, getTestForStaff, listTestsForStaff, testBatchOptions, updateTestDetails } from "@/lib/exams/builder";
import { testDetailsSchema } from "@/lib/exams/schema";
import { createLecture, lectureFormOptions } from "@/lib/lectures/lectures";
import { createMaterial, materialFormOptions } from "@/lib/materials/materials";
import { teacherCourses } from "@/lib/teaching/my-courses";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

describe("managing series", () => {
  it("creates a series with one batch, apart from the courses", async () => {
    const w = await examWorld();
    const s = await makeSeries(w, { includedIn: [w.course._id.toString()], highlights: ["Chapter tests"] });
    expect(await Batch.countDocuments({ course: s.id })).toBe(1);
    expect(await getTestSeriesAdmin(s.id)).toMatchObject({ title: "PAU Test Series", slug: "pau-test-series", includedIn: [{ title: "Crash" }], validityDays: 365, published: 0, students: 2 });
    expect((await listCoursesAdmin()).map((c) => c.title)).toEqual(["Crash"]);
    expect(await getCourseAdmin(s.id)).toBeNull();
    await expect(deleteCourse(s.id, w.admin)).rejects.toThrow();
    expect(await Course.countDocuments({ _id: s.id })).toBe(1);
  });

  it("treats courses saved before series existed as courses", async () => {
    const w = await examWorld();
    await Course.collection.updateOne({ _id: w.course._id }, { $unset: { kind: 1, includedIn: 1 } });
    expect((await listCoursesAdmin()).map((c) => c.title)).toEqual(["Crash"]);
    const s = await makeSeries(w, { includedIn: [w.course._id.toString()] });
    expect((await getTestSeriesAdmin(s.id))!.includedIn).toHaveLength(1);
    expect((await testBatchOptions(w.admin, "course"))).toHaveLength(2);
  });

  it("updates, refuses a taken address and a series inside a series", async () => {
    const w = await examWorld();
    const s = await makeSeries(w);
    const two = await makeSeries(w, { title: "Second" });
    await updateTestSeries(s.id, { ...s.input, title: "Renamed", slug: "renamed", isPublished: false }, w.admin);
    expect(await getTestSeriesAdmin(s.id)).toMatchObject({ title: "Renamed", isPublished: false });
    await expect(updateTestSeries(s.id, { ...s.input, slug: "second" }, w.admin)).rejects.toMatchObject({ field: "slug" });
    await expect(updateTestSeries(s.id, { ...s.input, includedIn: [two.id] }, w.admin)).rejects.toMatchObject({ field: "includedIn" });
    await expect(updateTestSeries(w.course._id.toString(), s.input, w.admin)).rejects.toThrow("no longer exists"); // a course is not a series
  });

  it("keeps its banner when only the details change, shows it on the website, and can lose it", async () => {
    const w = await examWorld();
    const s = await makeSeries(w);
    const banner = "/media/aaaaaaaaaaaaaaaaaaaaaaaa";
    await updateTestSeries(s.id, s.input, w.admin, banner);
    await updateTestSeries(s.id, { ...s.input, title: "Renamed" }, w.admin);
    expect((await getTestSeriesAdmin(s.id))!.thumbnail).toBe(banner);
    expect((await listTestSeries())[0].thumbnail).toBe(banner);
    await updateTestSeries(s.id, s.input, w.admin, null);
    expect((await getTestSeriesAdmin(s.id))!.thumbnail).toBeNull();
  });

  it("deletes only an unused series", async () => {
    const w = await examWorld();
    const s = await makeSeries(w);
    const e = await enrol(w.student.id, s.id, s.batchId);
    await expect(deleteTestSeries(s.id, w.admin)).rejects.toThrow("students");
    await Enrolment.deleteOne({ _id: e._id });
    const t = await createTest(w.details({ area: "series", batches: [s.batchId] }), w.admin);
    await expect(deleteTestSeries(s.id, w.admin)).rejects.toThrow("tests");
    await Test.deleteOne({ _id: t });
    await deleteTestSeries(s.id, w.admin);
    expect(await listTestSeriesAdmin()).toEqual([]);
    expect(await Batch.countDocuments({ course: s.id })).toBe(0);
  });
});

describe("a series takes tests only", () => {
  it("is left out of the pickers, and refused on the server, for classes, lectures and materials", async () => {
    const w = await examWorld();
    const s = await makeSeries(w);
    await TeacherAssignment.create({ teacher: w.teacher.id, batch: s.batchId, subjects: [w.bio._id] });
    const pickers = await Promise.all([classFormOptions(), teacherClassOptions(w.teacher.id), materialFormOptions(w.admin), materialFormOptions(w.teacher), lectureFormOptions(w.admin), lectureFormOptions(w.teacher)]);
    for (const p of pickers) {
      expect(p.batches.length).toBeGreaterThan(0);
      expect(p.batches.map((b) => b.value)).not.toContain(s.batchId);
    }
    const cls = {
      title: "C", batches: [s.batchId], subjectId: w.bio._id.toString(), chapterId: null, topicId: null, teacherId: null, platform: "google_meet",
      meetingUrl: "https://meet.google.com/abc-defg-hij", notes: "", startAt: "2030-01-10T10:00", durationMin: 60, allowClash: false,
    };
    const refused = { field: "batches", message: expect.stringContaining("test series") };
    await expect(createClass(cls as never, w.admin)).rejects.toMatchObject(refused);
    await expect(requestClass(cls as never, w.teacher)).rejects.toMatchObject(refused);
    const file = { title: "X", description: "", batches: [s.batchId], subjectId: w.bio._id.toString(), chapterId: null, topicId: null, isFree: false, isPublished: true };
    await expect(createMaterial({ ...file, type: "notes", fileKey: "k" } as never, w.admin)).rejects.toMatchObject(refused);
    await expect(createLecture({ ...file, liveClassId: null, videoKey: "k", durationSec: null } as never, w.admin)).rejects.toMatchObject(refused);
  });

  it("can't be bought through the old online checkout", async () => {
    const w = await examWorld();
    const s = await makeSeries(w);
    await expect(startCheckout({ id: w.student.id, name: "S", email: "s@x.com", role: "student" } as never, { courseId: s.id, batchId: s.batchId })).rejects.toThrow("not available");
    expect(await Payment.countDocuments()).toBe(0);
  });
});

describe("giving access", () => {
  it("lists series apart from courses and says which courses include them", async () => {
    const w = await examWorld();
    const s = await makeSeries(w, { includedIn: [w.course._id.toString()] });
    const hidden = await makeSeries(w, { title: "Hidden", isPublished: false });
    const options = await accessOptions();
    expect(options.filter((o) => !o.isSeries)).toHaveLength(2);
    expect(options.find((o) => o.batchId === s.batchId)).toMatchObject({ isSeries: true, inAll: true, note: "already included in Crash" });
    expect(options.find((o) => o.batchId === hidden.batchId)).toMatchObject({ isSeries: true, inAll: false, note: "hidden" });
  });

  it("grants a series alone, and records one payment for a course and a series", async () => {
    const w = await examWorld();
    const s = await makeSeries(w, { validityDays: 100 });
    expect(await grantAccess({ studentId: w.student.id, batchIds: [s.batchId] }, w.admin)).toEqual({ granted: 1, skipped: 0 });
    const e = (await Enrolment.findOne({ student: w.student.id, batch: s.batchId }).lean())!;
    expect(e.validUntil).toEqual(LIFETIME);

    const r = await recordOfflinePayment({ studentEmail: "new@x.com", studentName: "New Student", batchIds: [w.a._id.toString(), s.batchId], amount: 500, method: "cash", paidOn: "2026-12-01", reference: "", note: "" }, w.admin);
    expect(await Enrolment.countDocuments({ student: r.studentId, status: "active" })).toBe(2);
    const paid = (await Enrolment.findOne({ student: r.studentId, batch: s.batchId }).lean())!; // a payment uses the series' own length
    expect(Math.round((paid.validUntil.getTime() - Date.now()) / 86_400_000)).toBe(100);
  });
});

describe("who a test is for", () => {
  it("takes test series or course batches, never both", async () => {
    const w = await examWorld();
    const s = await makeSeries(w);
    const both = [s.batchId, w.a._id.toString()];
    await expect(createTest(w.details({ area: "series", batches: both }), w.admin)).rejects.toMatchObject({ field: "batches" });
    await expect(createTest(w.details({ area: "course", batches: both }), w.admin)).rejects.toMatchObject({ field: "batches" });
    const id = await createTest(w.details({ title: "S1", area: "series", batches: [s.batchId] }), w.admin);
    // Series batches can't stay when it becomes a test for course students only.
    await expect(updateTestDetails(id, w.details({ area: "course", batches: [s.batchId] }), w.admin)).rejects.toMatchObject({ field: "batches" });
    await createTest(w.details({ title: "C1" }), w.admin);
    const list = async (area: "course" | "series") => (await listTestsForStaff(w.admin, "draft", area)).map((t) => t.title);
    expect(await list("series")).toEqual(["S1"]);
    expect(await list("course")).toEqual(["C1"]);
    expect((await listTestsForStaff(w.admin, "draft")).map((t) => [t.title, t.area]).sort()).toEqual([["C1", "course"], ["S1", "series"]]);
    expect(await testBatchOptions(w.admin, "series")).toEqual([{ value: s.batchId, label: "PAU Test Series", hint: "Not included in any course yet" }]);
    expect((await testBatchOptions(w.admin, "course")).map((b) => b.value)).not.toContain(s.batchId);
    const parsed = testDetailsSchema.safeParse({ title: "T", area: "series", type: "mock", durationMin: "60", showAnswers: "manual", batches: [] });
    expect(parsed.error!.issues[0].message).toBe("Choose at least one test series, or make the test free");
  });

  it("keeps older tests for course students only", async () => {
    const w = await examWorld();
    const id = await createTest(w.details({ title: "Old" }), w.admin);
    await Test.collection.updateMany({}, { $unset: { area: 1 } });
    expect((await listTestsForStaff(w.admin, "draft", "course")).map((t) => t.title)).toEqual(["Old"]);
    expect(await listTestsForStaff(w.admin, "draft", "series")).toEqual([]);
    expect((await getTestForStaff(w.admin, id))!.area).toBe("course");
  });

  it("changes who gets a test, and copies keep it", async () => {
    const w = await examWorld();
    const s = await makeSeries(w);
    const id = await publishedTest(w);
    await updateTestDetails(id, w.details({ area: "series", batches: [s.batchId] }), w.admin);
    expect(await getTestForStaff(w.admin, id)).toMatchObject({ area: "series", status: "published", form: { batches: [s.batchId] } });
    expect(await getTestForStaff(w.admin, await duplicateTest(id, w.admin))).toMatchObject({ area: "series", status: "draft", form: { batches: [s.batchId] } });
    await updateTestDetails(id, w.details({ area: "course" }), w.admin);
    expect((await listTestsForStaff(w.admin, "published", "course")).map((t) => t.id)).toEqual([id]);
  });

  it("gives teachers only the series they are assigned to", async () => {
    const w = await examWorld();
    const s = await makeSeries(w);
    await makeSeries(w, { title: "Not theirs" });
    expect(await listTestSeriesForStaff(w.teacher)).toEqual([]);
    await expect(createTest(w.details({ area: "series", batches: [s.batchId] }), w.teacher)).rejects.toMatchObject({ field: "batches" });
    expect((await assignmentOptions()).map((o) => o.label)).toContain("Test series: PAU Test Series");
    await saveAssignment(w.teacher.id, { batchId: s.batchId, subjects: [w.bio._id.toString()] }, w.admin);
    expect((await listTestSeriesForStaff(w.teacher)).map((x) => x.title)).toEqual(["PAU Test Series"]);
    await createTest(w.details({ area: "series", batches: [s.batchId] }), w.teacher);
    // A series has no syllabus or batches to manage, so it stays off "My courses".
    expect((await teacherCourses(w.teacher.id)).courses.map((c) => c.title)).toEqual(["Crash"]);
  });
});
