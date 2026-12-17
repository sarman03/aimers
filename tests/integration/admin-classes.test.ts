import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { drainEmailQueue } from "@/lib/email/queue";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { Announcement, AuditLog, Batch, Chapter, Course, DevEmail, EmailQueue, Enrolment, ExamCategory, Faculty, LiveClass, Subject } from "@/lib/db/models";
import { toDateTimeInput } from "@/lib/admin/dates";
import { AdminRuleError, FieldError } from "@/lib/admin/errors";
import { cancelClass, classSchema, createClass, displayStatus, getClassAdmin, listClassesAdmin, rescheduleClass, updateClass } from "@/lib/admin/classes/classes";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const actor = { id: new mongoose.Types.ObjectId().toString(), role: "admin" as const };
const HOUR = 3_600_000;
const DAY = 86_400_000;
const at = (ms: number) => toDateTimeInput(new Date(Date.now() + ms));

async function setup() {
  const cat = await ExamCategory.create({ name: "PAU CET", shortName: "PAU CET", slug: "pau-cet" });
  const course = await Course.create({ title: "Crash", slug: "crash", examCategory: cat._id, price: 1 });
  const [a, b] = await Batch.create([{ course: course._id, name: "Morning", startDate: new Date() }, { course: course._id, name: "Evening", startDate: new Date() }]);
  const subject = await Subject.create({ name: "Biology" });
  const other = await Subject.create({ name: "Maths" });
  const chapter = await Chapter.create({ subject: subject._id, name: "Cell" });
  const faculty = await Faculty.create({ name: "Armaan Sood", slug: "armaan" });
  const users = mongoose.connection.db!.collection("users");
  const mk = async (email: string) => (await users.insertOne({ email, name: email.split("@")[0], role: "student" })).insertedId;
  const [inA, inB, expired] = [await mk("in-a@x.com"), await mk("in-b@x.com"), await mk("old@x.com")];
  const e = (student: mongoose.Types.ObjectId, batch: mongoose.Types.ObjectId, until: number) =>
    ({ student, course: course._id, batch, validFrom: new Date(), validUntil: new Date(Date.now() + until), source: "offline" as const });
  await Enrolment.create([e(inA, a._id, 30 * DAY), e(inB, b._id, 30 * DAY), e(expired, a._id, -DAY)]);
  const input = classSchema.parse({
    title: "Cell structure", batches: [a._id.toString()], subjectId: subject._id.toString(), chapterId: chapter._id.toString(), topicId: "",
    teacherId: faculty._id.toString(), platform: "google_meet", meetingUrl: "https://meet.google.com/abc-defg-hij", notes: "", startAt: at(DAY), durationMin: "60",
  });
  return { input, batchA: a._id.toString(), other: other._id.toString() };
}

describe("admin live classes", () => {
  it("validates the form", () => {
    const base = { title: "x", batches: [], subjectId: "", platform: "google_meet", meetingUrl: "https://zoom.us/j/1", startAt: at(-DAY), durationMin: "90" };
    const r = classSchema.safeParse(base);
    expect(Object.keys(r.error!.flatten().fieldErrors)).toEqual(expect.arrayContaining(["batches", "subjectId", "meetingUrl", "startAt", "durationMin"]));
    expect(classSchema.safeParse({ ...base, platform: "zoom", meetingUrl: "http://zoom.us/j/1" }).error!.flatten().fieldErrors.meetingUrl).toEqual(["The link must start with https://"]);
  });

  it("creates, lists, edits and checks references", async () => {
    const s = await setup();
    const id = await createClass(s.input, actor);
    const row = await getClassAdmin(id);
    expect(row).toMatchObject({ title: "Cell structure", subject: "Biology", chapter: "Cell", teacher: "Armaan Sood", displayStatus: "scheduled", batches: [{ label: "Crash: Morning" }] });
    expect((await listClassesAdmin({ when: "upcoming" })).total).toBe(1);
    expect((await listClassesAdmin({ when: "past" })).total).toBe(0);
    await expect(createClass({ ...s.input, subjectId: s.other }, actor)).rejects.toThrow(FieldError); // chapter not in Maths
    await updateClass(id, { ...s.input, title: "Cell biology", notes: "Bring notes" }, actor);
    expect(await getClassAdmin(id)).toMatchObject({ title: "Cell biology", notes: "Bring notes" });
  });

  it("reschedules: keeps the old time, posts a batch announcement and emails active students of the batch only", async () => {
    const s = await setup();
    const id = await createClass(s.input, actor);
    const oldStart = (await LiveClass.findById(id).lean())!.startAt;
    const r = await rescheduleClass(id, { startAt: at(2 * DAY), durationMin: 45, reason: "Teacher travelling" }, actor);
    expect(r.emailed).toBe(1);
    const c = await LiveClass.findById(id).lean();
    expect(c).toMatchObject({ status: "rescheduled", durationMin: 45 });
    expect(c!.previousStartAt.map((d) => d.getTime())).toEqual([oldStart.getTime()]);
    const ann = await Announcement.findOne().lean();
    expect(ann).toMatchObject({ audience: "batches", body: "Teacher travelling" });
    expect(ann!.title).toMatch(/^Class rescheduled: Cell structure is now/);
    expect(ann!.batches.map(String)).toEqual([s.batchA]);
    expect(await EmailQueue.countDocuments({ subject: "Class rescheduled: Cell structure", kind: "class_change" })).toBe(1);
    await drainEmailQueue();
    expect(await DevEmail.countDocuments({ subject: "Class rescheduled: Cell structure" })).toBe(1);
    expect(await DevEmail.findOne({ to: "in-a@x.com" })).toBeTruthy();
    expect(await AuditLog.countDocuments({ action: "live_class.rescheduled" })).toBe(1);
  });

  it("cancels once, notifies, and blocks later changes", async () => {
    const s = await setup();
    const id = await createClass(s.input, actor);
    expect((await cancelClass(id, { reason: "Holiday" }, actor)).emailed).toBe(1);
    expect(await LiveClass.findById(id).lean()).toMatchObject({ status: "cancelled", cancelReason: "Holiday" });
    await expect(cancelClass(id, { reason: "" }, actor)).rejects.toThrow(AdminRuleError);
    await expect(rescheduleClass(id, { startAt: at(3 * DAY), durationMin: 60, reason: "" }, actor)).rejects.toThrow(/can't be rescheduled/);
    await expect(updateClass(id, s.input, actor)).rejects.toThrow(/can't be edited/);
    expect((await getClassAdmin(id))!.displayStatus).toBe("cancelled");
  });

  it("derives live and completed", () => {
    const now = new Date();
    expect(displayStatus({ status: "scheduled", startAt: new Date(now.getTime() - 10 * 60_000), durationMin: 60 }, now)).toBe("live");
    expect(displayStatus({ status: "rescheduled", startAt: new Date(now.getTime() - 2 * HOUR), durationMin: 60 }, now)).toBe("completed");
  });
});
