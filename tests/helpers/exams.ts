import mongoose from "mongoose";
import { Batch, Chapter, Course, Enrolment, ExamCategory, Question, Subject, TeacherAssignment } from "@/lib/db/models";
import type { TestDetailsInput } from "@/lib/exams/schema";

const DAY = 86_400_000;

/** A small world: one course with two batches, Biology (Cell, Genetics) and Chemistry, staff and students, and a bank. */
export async function examWorld() {
  const exam = await ExamCategory.create({ name: "PAU CET", shortName: "PAU CET", slug: "pau-cet" });
  const course = await Course.create({ title: "Crash", slug: "crash", examCategory: exam._id, price: 1 });
  const [a, b] = await Batch.create([{ course: course._id, name: "Morning", startDate: new Date(), examDate: new Date("2099-05-12T18:29:59.000Z") }, { course: course._id, name: "Evening", startDate: new Date(), examDate: new Date("2099-05-12T18:29:59.000Z") }]);
  const [bio, chem] = await Subject.create([{ name: "Biology" }, { name: "Chemistry" }]);
  const [cell, genetics] = await Chapter.create([{ name: "Cell", subject: bio._id }, { name: "Genetics", subject: bio._id }]);
  const users = mongoose.connection.db!.collection("users");
  const ins = async (doc: Record<string, unknown>) => (await users.insertOne(doc)).insertedId.toString();
  const admin = { id: await ins({ email: "a@x.com", name: "Asha", role: "admin" }), role: "admin" as const };
  const teacher = { id: await ins({ email: "t@x.com", name: "Tara", role: "teacher" }), role: "teacher" as const };
  const teacher2 = { id: await ins({ email: "t2@x.com", name: "Tej", role: "teacher" }), role: "teacher" as const };
  const student = { id: await ins({ email: "s@x.com", name: "Sia", role: "student" }), role: "student" as const };
  const other = { id: await ins({ email: "o@x.com", name: "Om", role: "student" }), role: "student" as const };
  await TeacherAssignment.create({ teacher: teacher.id, batch: a._id, subjects: [bio._id] });
  await Enrolment.create({ student: student.id, course: course._id, batch: a._id, validFrom: new Date(), validUntil: new Date(Date.now() + 30 * DAY), source: "offline" });
  await Enrolment.create({ student: other.id, course: course._id, batch: b._id, validFrom: new Date(), validUntil: new Date(Date.now() + 30 * DAY), source: "offline" });

  let n = 0;
  const q = async (over: Record<string, unknown> = {}) => {
    n++;
    const doc = await Question.create({
      text: `Question ${n}`,
      options: [{ id: `a${n}xx`, text: "A" }, { id: `b${n}xx`, text: "B" }, { id: `c${n}xx`, text: "C" }, { id: `d${n}xx`, text: "D" }],
      correctOptionId: `b${n}xx`, explanation: `Because ${n}`, subject: bio._id, chapter: cell._id, difficulty: "medium", createdBy: new mongoose.Types.ObjectId(admin.id),
      ...over,
    });
    return doc._id.toString();
  };
  const details = (over: Partial<TestDetailsInput> = {}): TestDetailsInput => ({
    title: "Cell test", area: "course", type: "chapter", instructions: "", batches: [a._id.toString()], isFree: false, durationMin: 30, windowStart: null, windowEnd: null,
    maxAttempts: 1, passingPercent: null, shuffleQuestions: false, shuffleOptions: false, showAnswers: "immediate", ...over,
  });
  return { exam, course, a, b, bio, chem, cell, genetics, admin, teacher, teacher2, student, other, q, details };
}
