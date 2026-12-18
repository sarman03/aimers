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
    expect(sent[0].text).toContain("Under 18");
    await markRequestsActivated(studentId, [courseId]);
    await recordEnrolmentRequest(studentId, courseId);
    expect(await EmailQueue.countDocuments({ kind: "team_enrolment" })).toBe(2);
  });

  it("lists requests for admins with a guardian reminder, and dismisses them", async () => {
    const { studentId, courseId } = await setup();
    await recordEnrolmentRequest(studentId, courseId);
    const { rows, counts } = await listRequestsAdmin({ status: "new" });
    expect(counts).toEqual({ new: 1, activated: 0, dismissed: 0 });
    expect(rows[0]).toMatchObject({ course: { title: "PAU CET & BSET Course 2027" }, student: { name: "Asha Rani", mobile: "9812345678", needsConsent: true } });
    await setRequestStatus(rows[0].id, "dismissed", actor);
    expect((await listRequestsAdmin({ status: "dismissed" })).total).toBe(1);
    await expect(setRequestStatus("nope", "new", actor)).rejects.toThrow();
  });
});
