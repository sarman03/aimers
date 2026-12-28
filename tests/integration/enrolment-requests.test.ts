import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { Batch, Course, EmailQueue, Enrolment, EnrolmentRequest, ExamCategory, SiteContent } from "@/lib/db/models";
import { countNewRequests, getEnrolView, listRequestsAdmin, markRequestsActivated, recordEnrolmentRequest, setRequestStatus } from "@/lib/enrolments/requests";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const DAY = 86_400_000;
const actor = { id: new mongoose.Types.ObjectId().toString(), role: "admin" as const };

async function setup() {
  const cat = await ExamCategory.create({ name: "PAU CET", shortName: "PAU CET", slug: "pau-cet" });
  const course = await Course.create({ title: "PAU CET & BSET Course 2027", slug: "pau", examCategory: cat._id, price: 1 });
  const batch = await Batch.create({ course: course._id, name: "Fateh Batch 2027", startDate: new Date("2027-01-12T00:00:00+05:30") });
  const { insertedId } = await mongoose.connection.db!.collection("users").insertOne({
    name: "Asha Rani", email: "asha@x.com", role: "student", mobile: "9812345678", city: "Ludhiana", state: "Punjab", targetExam: "pau-cet", dateOfBirth: "2015-01-01",
  });
  return { course, batch, studentId: insertedId.toString(), courseId: course._id.toString() };
}

describe("enrolment requests", () => {
  it("drafts the message with the student's details and leaves out what's missing", async () => {
    const { studentId } = await setup();
    const v = await getEnrolView("pau", studentId);
    expect(v!.message).toBe(
      "Hello Aimers, I want to enrol in PAU CET & BSET Course 2027 (Fateh Batch 2027).\n\nMy details:\nName: Asha Rani\nMobile: 9812345678\nEmail: asha@x.com\nCity: Ludhiana, Punjab\nTarget exam: PAU CET\n\nPlease share the fee and payment details.",
    );
    await mongoose.connection.db!.collection("users").updateOne({}, { $unset: { mobile: 1, city: 1, state: 1, targetExam: 1 } });
    expect((await getEnrolView("pau", studentId))!.message).not.toMatch(/Mobile|City|Target/);
    expect(await getEnrolView("nope", studentId)).toBeNull();
  });

  it("treats a course as already owned until it is close to ending, so it can be renewed", async () => {
    const { course, batch, studentId } = await setup();
    const e = await Enrolment.create({ student: studentId, course: course._id, batch: batch._id, validFrom: new Date(), validUntil: new Date(Date.now() + 100 * DAY), source: "offline" });
    expect((await getEnrolView("pau", studentId))!.activeEnrolmentId).toBe(e._id.toString());
    await Enrolment.updateOne({}, { $set: { validUntil: new Date(Date.now() + 5 * DAY) } });
    expect((await getEnrolView("pau", studentId))!.activeEnrolmentId).toBeNull();
  });

  it("keeps one request per student and course, counts presses and reopens it", async () => {
    const { studentId, courseId } = await setup();
    await Promise.all([recordEnrolmentRequest(studentId, courseId), recordEnrolmentRequest(studentId, courseId)]);
    expect(await EnrolmentRequest.find().lean()).toMatchObject([{ status: "new", clicks: 2 }]);
    await markRequestsActivated(studentId, [courseId]);
    expect(await countNewRequests()).toBe(0);
    await recordEnrolmentRequest(studentId, courseId);
    expect(await countNewRequests()).toBe(1);
    await recordEnrolmentRequest(studentId, "not-an-id");
    expect(await EnrolmentRequest.countDocuments()).toBe(1);
  });

  it("emails the team once per request, not for repeat presses", async () => {
    const { studentId, courseId } = await setup();
    await SiteContent.create({ key: "contact", data: { email: "team@x.com" } });
    await recordEnrolmentRequest(studentId, courseId);
    await recordEnrolmentRequest(studentId, courseId);
    const sent = await EmailQueue.find({ kind: "team_enrolment" }).lean();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: "team@x.com", subject: "New enrolment request: Asha Rani, PAU CET & BSET Course 2027" });
    expect(sent[0].text).toMatch(/Mobile: 9812345678[\s\S]*admin\/enrolments/);
    expect(sent[0].text).not.toContain("Under 18");
    await markRequestsActivated(studentId, [courseId]);
    await recordEnrolmentRequest(studentId, courseId);
    expect(await EmailQueue.countDocuments({ kind: "team_enrolment" })).toBe(2);
  });

  it("lists requests for admins and dismisses them", async () => {
    const { studentId, courseId } = await setup();
    await recordEnrolmentRequest(studentId, courseId);
    const { rows, counts } = await listRequestsAdmin({ status: "new" });
    expect(counts).toEqual({ new: 1, activated: 0, dismissed: 0 });
    expect(rows[0]).toMatchObject({ course: { title: "PAU CET & BSET Course 2027" }, student: { name: "Asha Rani", mobile: "9812345678" } });
    await setRequestStatus(rows[0].id, "dismissed", actor);
    expect((await listRequestsAdmin({ status: "dismissed" })).total).toBe(1);
    await expect(setRequestStatus("nope", "new", actor)).rejects.toThrow();
  });

  it("lists every status together: new first, then activated, then dismissed", async () => {
    const { courseId } = await setup();
    const ids = Array.from({ length: 4 }, () => new mongoose.Types.ObjectId().toString());
    const at = (n: number) => new Date(Date.now() - n * DAY);
    await EnrolmentRequest.create([
      { student: ids[0], course: courseId, status: "dismissed", lastClickedAt: at(0) },
      { student: ids[1], course: courseId, status: "activated", lastClickedAt: at(1) },
      { student: ids[2], course: courseId, status: "new", lastClickedAt: at(3) },
      { student: ids[3], course: courseId, status: "new", lastClickedAt: at(2) },
    ]);
    const { rows, total, counts } = await listRequestsAdmin({ status: "all" });
    expect(rows.map((r) => r.student.id)).toEqual([ids[3], ids[2], ids[1], ids[0]]);
    expect(total).toBe(4);
    expect(counts).toEqual({ new: 2, activated: 1, dismissed: 1 });
  });

  it("shows a request as activated once the student has access, except near the end when they may renew", async () => {
    const { course, batch, studentId, courseId } = await setup();
    await recordEnrolmentRequest(studentId, courseId);
    await Enrolment.create({ student: studentId, course: course._id, batch: batch._id, validFrom: new Date(), validUntil: new Date(Date.now() + 100 * DAY), source: "offline" });
    const all = await listRequestsAdmin({ status: "all" });
    expect(all.rows[0].status).toBe("activated");
    expect(all.counts).toEqual({ new: 0, activated: 1, dismissed: 0 });
    expect((await listRequestsAdmin({ status: "new" })).rows).toEqual([]);
    expect((await listRequestsAdmin({ status: "activated" })).rows).toHaveLength(1);
    expect(await countNewRequests()).toBe(0);
    for (const change of [{ validUntil: new Date(Date.now() + 5 * DAY) }, { validUntil: new Date(Date.now() + 100 * DAY), status: "suspended" as const }]) {
      await Enrolment.updateOne({}, { $set: change });
      expect((await listRequestsAdmin({ status: "all" })).rows[0].status).toBe("new");
      expect(await countNewRequests()).toBe(1);
    }
  });

  it("counts access to a series through a course that includes it, but only for that student", async () => {
    const { course, batch, studentId } = await setup();
    const series = await Course.create({ title: "PAU Test Series", slug: "pau-series", kind: "test_series", examCategory: course.examCategory, price: 1, includedIn: [course._id] });
    const other = new mongoose.Types.ObjectId().toString();
    await EnrolmentRequest.create([studentId, other].map((student) => ({ student, course: series._id, status: "new" as const, lastClickedAt: new Date() })));
    await Enrolment.create({ student: studentId, course: course._id, batch: batch._id, validFrom: new Date(), validUntil: new Date(Date.now() + 100 * DAY), source: "offline" });
    const { rows } = await listRequestsAdmin({ status: "all" });
    expect(rows.map((r) => [r.student.id, r.status])).toEqual([[other, "new"], [studentId, "activated"]]);
  });
});
