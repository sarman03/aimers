import mongoose from "mongoose";
import { z } from "zod";
import { connectDB } from "@/lib/db/connect";
import { APPROVED_CLASS, Course, Enrolment, Feedback, LiveClass } from "@/lib/db/models";
import { FieldError } from "@/lib/admin/errors";
import { intField, objectId, optionalText } from "@/lib/admin/form-data";
import { formatDateTime } from "@/lib/format";

export const DAILY_FEEDBACK_LIMIT = 5;
const DAY = 86_400_000;
const optionalId = z.preprocess((v) => (v === "" || v == null ? null : v), objectId.nullable());

export const feedbackSchema = z.object({
  rating: intField("Rating", 1, 5),
  comment: optionalText(1000),
  courseId: optionalId,
  classId: optionalId,
});
export type FeedbackInput = z.infer<typeof feedbackSchema>;

/** A reason the feedback couldn't be accepted, shown to the student as-is. */
export class FeedbackError extends Error {}

/** Courses the student has (or had) and classes of their batches from the last 30 days, for the form. */
export async function feedbackOptions(studentId: string, now = new Date()) {
  await connectDB();
  const enrolments = await Enrolment.find({ student: studentId }, { course: 1, batch: 1 }).lean();
  const [courses, classes] = await Promise.all([
    Course.find({ _id: { $in: enrolments.map((e) => e.course) } }, { title: 1 }).sort({ title: 1 }).lean(),
    LiveClass.find(
      { ...APPROVED_CLASS, batches: { $in: enrolments.map((e) => e.batch) }, status: { $ne: "cancelled" }, startAt: { $lte: now, $gte: new Date(now.getTime() - 30 * DAY) } },
      { title: 1, startAt: 1 },
    ).sort({ startAt: -1 }).limit(20).lean(),
  ]);
  return {
    courses: courses.map((c) => ({ value: c._id.toString(), label: c.title })),
    classes: classes.map((c) => ({ value: c._id.toString(), label: `${c.title} (${formatDateTime(c.startAt.toISOString())})` })),
  };
}

export async function submitFeedback(studentId: string, input: FeedbackInput, now = new Date()): Promise<void> {
  await connectDB();
  const recent = await Feedback.countDocuments({ student: studentId, createdAt: { $gt: new Date(now.getTime() - DAY) } });
  if (recent >= DAILY_FEEDBACK_LIMIT) throw new FeedbackError("Thanks! You've sent a lot of feedback today. Please try again tomorrow, or message us on WhatsApp.");
  const enrolments = await Enrolment.find({ student: studentId }, { course: 1, batch: 1 }).lean();
  if (input.courseId && !enrolments.some((e) => e.course.toString() === input.courseId)) throw new FieldError("courseId", "Choose one of your courses");
  if (input.classId) {
    const ok = await LiveClass.exists({ _id: input.classId, ...APPROVED_CLASS, batches: { $in: enrolments.map((e) => e.batch) }, startAt: { $lte: now } });
    if (!ok) throw new FieldError("classId", "Choose one of your recent classes");
  }
  await Feedback.create({
    student: new mongoose.Types.ObjectId(studentId),
    course: input.courseId ? new mongoose.Types.ObjectId(input.courseId) : null,
    liveClass: input.classId ? new mongoose.Types.ObjectId(input.classId) : null,
    rating: input.rating,
    comment: input.comment,
  });
}
