import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { Batch, Course, Enrolment, ExamCategory, Feedback, LiveClass, Subject } from "@/lib/db/models";
import { FieldError } from "@/lib/admin/errors";
import { countNewFeedback, listFeedbackAdmin, updateFeedback } from "@/lib/admin/content/feedback";
import { DAILY_FEEDBACK_LIMIT, feedbackOptions, feedbackSchema, submitFeedback } from "@/lib/feedback/feedback";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const DAY = 86_400_000;

async function setup() {
  const cat = await ExamCategory.create({ name: "PAU CET", shortName: "PAU CET", slug: "pau-cet" });
  const [mine, other] = await Course.create([
    { title: "Mine", slug: "mine", examCategory: cat._id, price: 1 },
    { title: "Other", slug: "other", examCategory: cat._id, price: 1 },
  ]);
  const batch = await Batch.create({ course: mine._id, name: "B", startDate: new Date() });
  const otherBatch = await Batch.create({ course: other._id, name: "O", startDate: new Date() });
  const student = (await mongoose.connection.db!.collection("users").insertOne({ name: "Asha", email: "asha@x.com", role: "student" })).insertedId.toString();
  await Enrolment.create({ student, course: mine._id, batch: batch._id, validFrom: new Date(), validUntil: new Date(Date.now() + DAY), source: "offline" });
  const subject = await Subject.create({ name: "Bio" });
  const mk = (b: mongoose.Types.ObjectId, startIn: number) => LiveClass.create({ title: "Class", batches: [b], subject: subject._id, startAt: new Date(Date.now() + startIn), durationMin: 60, meetingUrl: "https://meet.google.com/x" });
  const [past, future, foreign] = [await mk(batch._id, -DAY), await mk(batch._id, DAY), await mk(otherBatch._id, -DAY)];
  return { student, mine: mine._id.toString(), other: other._id.toString(), past: past._id.toString(), future: future._id.toString(), foreign: foreign._id.toString() };
}

describe("feedback", () => {
  it("validates and accepts feedback about the student's own course and past class", async () => {
    expect(feedbackSchema.safeParse({ rating: "6" }).success).toBe(false);
    const s = await setup();
    const opts = await feedbackOptions(s.student);
    expect(opts.courses.map((c) => c.label)).toEqual(["Mine"]);
    expect(opts.classes.map((c) => c.value)).toEqual([s.past]);
    await submitFeedback(s.student, feedbackSchema.parse({ rating: "5", comment: "Great class", courseId: s.mine, classId: s.past }));
    expect(await Feedback.findOne().lean()).toMatchObject({ rating: 5, comment: "Great class", status: "new" });
    await expect(submitFeedback(s.student, feedbackSchema.parse({ rating: "4", courseId: s.other }))).rejects.toThrow(FieldError);
    await expect(submitFeedback(s.student, feedbackSchema.parse({ rating: "4", classId: s.future }))).rejects.toThrow(FieldError);
    await expect(submitFeedback(s.student, feedbackSchema.parse({ rating: "4", classId: s.foreign }))).rejects.toThrow(FieldError);
  });

  it("limits how much one student can send per day", async () => {
    const s = await setup();
    for (let i = 0; i < DAILY_FEEDBACK_LIMIT; i++) await submitFeedback(s.student, feedbackSchema.parse({ rating: "3" }));
    await expect(submitFeedback(s.student, feedbackSchema.parse({ rating: "3" }))).rejects.toThrow(/try again tomorrow/);
  });

  it("lets the admin review feedback", async () => {
    const s = await setup();
    await submitFeedback(s.student, feedbackSchema.parse({ rating: "2", comment: "Audio was poor", classId: s.past }));
    expect(await countNewFeedback()).toBe(1);
    const list = await listFeedbackAdmin({ status: "new" });
    expect(list.rows[0]).toMatchObject({ rating: 2, liveClass: "Class", student: { name: "Asha" } });
    await updateFeedback(list.rows[0].id, { status: "reviewed", adminNote: "Mic replaced" }, { id: new mongoose.Types.ObjectId().toString(), role: "admin" });
    expect((await listFeedbackAdmin({ status: "all" })).counts).toEqual({ new: 0, reviewed: 1 });
  });
});
