import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { Batch, Course, Enrolment, ExamCategory, Faculty, InstalmentPlan, LiveClass, Payment, Question, Subject, TeacherAssignment, Test } from "@/lib/db/models";
import { createTestSeries, testSeriesSchema } from "@/lib/admin/catalog/test-series";
import { saveAnswer, startAttempt, submitAttempt } from "@/lib/exams/attempts";
import { addQuestions, createTest, publishTest } from "@/lib/exams/builder";
import { istDateTime, toDateInput } from "@/lib/admin/dates";
import { addDays, weekStart } from "@/lib/calendar/range";
import { connectDB, disconnectDB } from "@/lib/db/connect";
import { seed } from "@/lib/seed/seed";
import { addFreeVideos } from "@/lib/seed/free-videos";
import { seedUser } from "@/lib/seed/seed-users";

/** A test-only course whose batch the classes, lectures, materials and tests specs share; the real seed has no such course. */
async function seedSharedCourse() {
  const exam = await ExamCategory.findOne({ slug: "university-entrance" }).lean();
  const subjects = await Subject.find({ name: { $in: ["Physics", "Chemistry", "Biology", "Mathematics", "English"] } }).lean();
  const course = await Course.create({
    slug: "university-entrance-foundation-2027", title: "University Entrance Foundation Course 2027", examCategory: exam!._id,
    subjects: subjects.map((s) => s._id), price: 7999, mrp: 11999,
  });
  await Batch.create({ course: course._id, name: "University Entrance 2027 — Batch A", startDate: new Date("2027-02-01T03:30:00.000Z") });
}

/** Gives a seeded student an active enrolment in the course's first batch (classes.spec.ts). */
async function enrolForE2E(email: string, courseSlug: string) {
  const user = await mongoose.connection.db!.collection("users").findOne({ email });
  const course = await Course.findOne({ slug: courseSlug }).lean();
  const batch = await Batch.findOne({ course: course!._id }).sort({ startDate: 1 }).lean();
  await Enrolment.create({
    student: user!._id, course: course!._id, batch: batch!._id, status: "active", source: "admin_grant",
    validFrom: new Date(), validUntil: new Date(Date.now() + 365 * 86_400_000),
  });
}

/** A class in the course's first batch that started 5 minutes ago and runs an hour, for attendance (classes.spec.ts). */
async function seedLiveClass(courseSlug: string) {
  const course = await Course.findOne({ slug: courseSlug }).lean();
  const batch = await Batch.findOne({ course: course!._id }).sort({ startDate: 1 }).lean();
  const subject = await Subject.findOne().lean();
  await LiveClass.create({
    title: "Plant cells live", batches: [batch!._id], subject: subject!._id, startAt: new Date(Date.now() - 5 * 60_000), durationMin: 60,
    meetingUrl: "https://meet.google.com/xyz-abcd-efg",
  });
}

/** Six Biology questions for exams.spec.ts: option "Right answer N" is correct, the others are "Wrong answer N…". */
async function seedExamQuestions(authorEmail: string) {
  const author = await mongoose.connection.db!.collection("users").findOne({ email: authorEmail });
  const biology = await Subject.findOne({ name: "Biology" }).lean();
  for (let n = 1; n <= 6; n++) {
    await Question.create({
      text: `E2E exam question ${n}: pick the right answer.`,
      options: [
        { id: `r${n}`, text: `Right answer ${n}` },
        { id: `wa${n}`, text: `Wrong answer ${n}a` },
        { id: `wb${n}`, text: `Wrong answer ${n}b` },
        { id: `wc${n}`, text: `Wrong answer ${n}c` },
      ],
      correctOptionId: `r${n}`,
      explanation: `Because ${n} is right.`,
      subject: biology!._id,
      difficulty: "easy",
      createdBy: author!._id,
    });
  }
}

/** For account.spec.ts: a teacher with a website profile, teaching Chemistry in the shared course's batch. */
async function seedSettingsTeacher() {
  const users = mongoose.connection.db!.collection("users");
  const profile = await Faculty.create({ name: "Satnam Teacher", slug: "satnam-e2e", title: "Chemistry Faculty", bio: "Teaches chemistry.", isPublished: false });
  const user = await users.findOneAndUpdate({ email: "settings-teacher@example.com" }, { $set: { faculty: profile._id } });
  const course = await Course.findOne({ slug: "university-entrance-foundation-2027" }).lean();
  const batch = await Batch.findOne({ course: course!._id }).sort({ startDate: 1 }).lean();
  const chemistry = await Subject.findOne({ name: "Chemistry" }).lean();
  await TeacherAssignment.create({ teacher: user!._id.toString(), batch: batch!._id, subjects: [chemistry!._id] });
}

/**
 * For reports.spec.ts: a teacher assigned to the PAU CET batch, and two enrolled students who have finished one
 * published test ("Reports seed test", 4 Biology questions): Rhea scores 3/4, Rohan 0/4 (one wrong, three skipped).
 */
async function seedReports() {
  const users = mongoose.connection.db!.collection("users");
  const id = async (email: string) => (await users.findOne({ email }))!._id.toString();
  const course = await Course.findOne({ slug: "pau-cet-complete-course-2027" }).lean();
  const batch = await Batch.findOne({ course: course!._id }).sort({ startDate: 1 }).lean();
  const biology = await Subject.findOne({ name: "Biology" }).lean();
  await TeacherAssignment.create({ teacher: await id("reports-teacher@example.com"), batch: batch!._id, subjects: [biology!._id] });
  await enrolForE2E("reports-student@example.com", "pau-cet-complete-course-2027");
  await enrolForE2E("reports-low@example.com", "pau-cet-complete-course-2027");

  const admin = { id: await id("admin@example.com"), role: "admin" as const };
  const questions = [];
  for (let n = 1; n <= 4; n++) {
    const q = await Question.create({
      text: `Report question ${n}`, options: [{ id: `rr${n}`, text: "Right" }, { id: `rw${n}`, text: "Wrong" }], correctOptionId: `rr${n}`,
      subject: biology!._id, difficulty: "easy", createdBy: new mongoose.Types.ObjectId(admin.id),
    });
    questions.push(q._id.toString());
  }
  const testId = await createTest({
    title: "Reports seed test", area: "course", type: "chapter", instructions: "", batches: [batch!._id.toString()], isFree: false, durationMin: 30, windowStart: null, windowEnd: null,
    maxAttempts: 1, passingPercent: null, shuffleQuestions: false, shuffleOptions: false, skipOption: false, showAnswers: "immediate",
  }, admin);
  await addQuestions(testId, (await Test.findById(testId).lean())!.sections[0].key, questions, admin);
  await publishTest(testId, admin);
  const items = (await Test.findById(testId).lean())!.sections[0].questions;
  const take = async (email: string, picks: (string | null)[]) => {
    const student = await id(email);
    const { attemptId } = await startAttempt(student, testId);
    for (const [i, p] of picks.entries()) if (p) await saveAnswer(student, attemptId, items[i].key, { selectedOptionId: p, markedForReview: false });
    await submitAttempt(student, attemptId);
  };
  await take("reports-student@example.com", ["rr1", "rr2", "rr3", "rw4"]);
  await take("reports-low@example.com", ["rw1", null, null, null]);
}

/**
 * For calendar.spec.ts: an unpublished course of its own (so no other spec's classes clash with it), a teacher with a
 * profile, a student, and next week's items: a class on Wednesday at 10:00 and a test open Monday to Tuesday.
 */
async function seedCalendar() {
  const users = mongoose.connection.db!.collection("users");
  const exam = await ExamCategory.findOne({ slug: "ppmet" }).lean();
  const physics = await Subject.findOne({ name: "Physics" }).lean();
  const course = await Course.create({ slug: "calendar-e2e", title: "Calendar Course", examCategory: exam!._id, subjects: [physics!._id], price: 1, isPublished: false });
  const batch = await Batch.create({ course: course._id, name: "Calendar Batch", startDate: new Date() });
  const faculty = await Faculty.create({ name: "Kiran Calendar", slug: "kiran-e2e", title: "Physics Faculty", isPublished: false });
  const teacher = await users.findOneAndUpdate({ email: "calendar-teacher@example.com" }, { $set: { faculty: faculty._id } });
  await TeacherAssignment.create({ teacher: teacher!._id.toString(), batch: batch._id, subjects: [physics!._id] });
  await enrolForE2E("calendar-student@example.com", "calendar-e2e");
  const monday = addDays(weekStart(toDateInput(new Date())), 7);
  const at = (day: number, time: string) => istDateTime(`${addDays(monday, day)}T${time}`);
  const cls = { batches: [batch._id], subject: physics!._id, teacher: faculty._id, durationMin: 60, meetingUrl: "https://meet.google.com/cal-endr-tst" };
  await LiveClass.create({ ...cls, title: "Motion basics", startAt: at(2, "10:00") });
  await Test.create({ title: "Motion weekly test", type: "chapter", batches: [batch._id], durationMin: 30, status: "published", publishedAt: new Date(), windowStart: at(0, "09:00"), windowEnd: at(1, "21:00"), createdBy: teacher!._id });
}

/** For repeating-classes.spec.ts: an unpublished course of its own, whose Physics is taught by the spec's teacher. */
async function seedRepeats() {
  const exam = await ExamCategory.findOne({ slug: "ppmet" }).lean();
  const physics = await Subject.findOne({ name: "Physics" }).lean();
  const course = await Course.create({ slug: "repeat-e2e", title: "Repeat Course", examCategory: exam!._id, subjects: [physics!._id], price: 1, isPublished: false });
  const batch = await Batch.create({ course: course._id, name: "Repeat Batch", startDate: new Date() });
  const teacher = await mongoose.connection.db!.collection("users").findOne({ email: "repeat-teacher@example.com" });
  await TeacherAssignment.create({ teacher: teacher!._id.toString(), batch: batch._id, subjects: [physics!._id] });
}

/**
 * For study-plan.spec.ts: a test series for each of the two 2027 courses, a Biology teacher of both, a student of the
 * PPMET course, and one who has only its series.
 */
async function seedStudyPlan() {
  const users = mongoose.connection.db!.collection("users");
  const id = async (email: string) => (await users.findOne({ email }))!._id.toString();
  const admin = { id: await id("plan-admin@example.com"), role: "admin" as const };
  const biology = await Subject.findOne({ name: "Biology" }).lean();
  const courses = await Course.find({ slug: { $in: ["pau-cet-complete-course-2027", "ppmet-complete-course-2027"] } }).lean();
  for (const c of courses) {
    const input = testSeriesSchema.parse({ title: c.title.replace("Course", "Test Series"), examCategory: c.examCategory.toString(), includedIn: [c._id.toString()], isPublished: "on" });
    const series = await createTestSeries(input, admin);
    for (const course of [c._id, series]) {
      const batch = await Batch.findOne({ course }).sort({ startDate: 1 }).lean();
      await TeacherAssignment.create({ teacher: await id("plan-teacher@example.com"), batch: batch!._id, subjects: [biology!._id] });
    }
  }
  await enrolForE2E("plan-course@example.com", "ppmet-complete-course-2027");
  await enrolForE2E("plan-series@example.com", "ppmet-nursing-test-series-2027");
}

/** For instalments.spec.ts: a student whose second instalment is 10 days late, so access is paused. */
async function seedLateFees() {
  const user = await mongoose.connection.db!.collection("users").findOne({ email: "fees-student@example.com" });
  const course = (await Course.findOne({ slug: "university-entrance-foundation-2027" }).lean())!;
  const batch = (await Batch.findOne({ course: course._id }).lean())!;
  const day = (n: number) => new Date(Date.now() + n * 86_400_000);
  const plan = await InstalmentPlan.create({
    student: user!._id, unlocks: [{ course: course._id, batch: batch._id }], total: 1_100_000, parts: [{ amount: 300_000, dueOn: day(-10) }, { amount: 400_000, dueOn: day(30) }],
  });
  const p = await Payment.create({
    student: user!._id, course: course._id, batch: batch._id, amount: 400_000, method: "upi_offline", status: "paid", paidAt: day(-40), receiptNo: "AIM-2026-90001",
    plan: plan._id, instalment: { number: 1, paid: 400_000, total: 1_100_000 },
  });
  await Enrolment.create({ student: user!._id, course: course._id, batch: batch._id, status: "paused", source: "offline", validFrom: day(-40), validUntil: day(200), payment: p._id, plan: plan._id });
}

/** Same password as tests/e2e/helpers/login.ts. */
const seedLogin = (u: Parameters<typeof seedUser>[0]) => seedUser({ ...u, password: "e2e-password-1" });

async function main() {
  const mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri("aimers-e2e");
  await connectDB(uri);
  await seed({ whatsappNumber: "919876543210", contactPhone: "+91 98765 43210", contactEmail: "hello@example.com" });
  await seedSharedCourse();
  await seedLogin({ email: "admin@example.com", name: "Aimers Admin", role: "admin" });
  await seedLogin({ email: "teacher@example.com", name: "Test Teacher", role: "teacher" });
  await seedLogin({ email: "teacher2@example.com", name: "Second Teacher", role: "teacher" }); // used only by the wrong-code test
  await seedLogin({ email: "catalog-admin@example.com", name: "Catalogue Admin", role: "admin" }); // used only by admin-catalogue.spec.ts
  await seedLogin({ email: "content-admin@example.com", name: "Content Admin", role: "admin" }); // used only by admin-content.spec.ts
  await seedLogin({ email: "buyer@example.com", name: "Bhavna Buyer", role: "student" }); // used only by payments.spec.ts
  await seedLogin({ email: "payments-admin@example.com", name: "Payments Admin", role: "admin" }); // used only by payments.spec.ts
  await seedLogin({ email: "enrol-admin@example.com", name: "Enrol Admin", role: "admin" }); // used only by payments.spec.ts
  await seedLogin({ email: "classes-admin@example.com", name: "Classes Admin", role: "admin" }); // used only by classes.spec.ts
  await seedLogin({ email: "class-student@example.com", name: "Charan Student", role: "student" }); // used only by classes.spec.ts
  await enrolForE2E("class-student@example.com", "university-entrance-foundation-2027");
  await seedLiveClass("university-entrance-foundation-2027");
  await seedLogin({ email: "materials-admin@example.com", name: "Materials Admin", role: "admin" }); // used only by materials.spec.ts
  await seedLogin({ email: "materials-student@example.com", name: "Meera Student", role: "student" }); // used only by materials.spec.ts
  await seedLogin({ email: "materials-outsider@example.com", name: "Om Outsider", role: "student" }); // used only by materials.spec.ts
  await enrolForE2E("materials-student@example.com", "university-entrance-foundation-2027");
  await seedLogin({ email: "lectures-admin@example.com", name: "Lena Admin", role: "admin" }); // used only by lectures.spec.ts
  await seedLogin({ email: "lectures-student@example.com", name: "Lakshmi Student", role: "student" }); // used only by lectures.spec.ts
  await seedLogin({ email: "lectures-outsider@example.com", name: "Lalit Outsider", role: "student" }); // used only by lectures.spec.ts
  await enrolForE2E("lectures-student@example.com", "university-entrance-foundation-2027");
  await seedLogin({ email: "questions-admin@example.com", name: "Quentin Admin", role: "admin" }); // used only by questions.spec.ts
  await seedLogin({ email: "tests-admin@example.com", name: "Tara Admin", role: "admin" }); // used only by exams.spec.ts
  await seedLogin({ email: "tests-student@example.com", name: "Tanvi Student", role: "student" }); // used only by exams.spec.ts
  await enrolForE2E("tests-student@example.com", "university-entrance-foundation-2027");
  await seedExamQuestions("tests-admin@example.com");
  await seedLogin({ email: "reports-teacher@example.com", name: "Ritu Teacher", role: "teacher" }); // used only by reports.spec.ts
  await seedLogin({ email: "reports-student@example.com", name: "Rhea Student", role: "student" }); // used only by reports.spec.ts
  await seedLogin({ email: "reports-low@example.com", name: "Rohan Student", role: "student" }); // used only by reports.spec.ts (never logs in)
  await seedUser({ email: "no-password@example.com", name: "Nina Teacher", role: "teacher" }); // has no password yet; used only by auth.spec.ts
  await seedReports();
  await seedLogin({ email: "one-device@example.com", name: "Omkar Student", role: "student" }); // used only by single-login.spec.ts
  await seedLogin({ email: "one-device-admin@example.com", name: "Oni Admin", role: "admin" }); // used only by single-login.spec.ts
  await seedLogin({ email: "settings-admin@example.com", name: "Sana Admin", role: "admin" }); // used only by account.spec.ts
  await seedLogin({ email: "settings-student@example.com", name: "Simran Student", role: "student" }); // used only by account.spec.ts
  await seedLogin({ email: "settings-teacher@example.com", name: "Satnam Teacher", role: "teacher" }); // used only by account.spec.ts
  await seedSettingsTeacher();
  await seedLogin({ email: "series-admin@example.com", name: "Sonia Admin", role: "admin" }); // used only by test-series.spec.ts
  await seedLogin({ email: "series-buyer@example.com", name: "Bani Series", role: "student" }); // used only by test-series.spec.ts
  await seedLogin({ email: "series-course@example.com", name: "Kabir Course", role: "student" }); // used only by test-series.spec.ts
  await enrolForE2E("series-course@example.com", "university-entrance-foundation-2027");
  await seedLogin({ email: "series-visitor@example.com", name: "Vani Visitor", role: "student" }); // used only by test-series.spec.ts
  await seedLogin({ email: "calendar-admin@example.com", name: "Cara Admin", role: "admin" }); // used only by calendar.spec.ts
  await seedLogin({ email: "calendar-teacher@example.com", name: "Kiran Calendar", role: "teacher" }); // used only by calendar.spec.ts
  await seedLogin({ email: "calendar-student@example.com", name: "Chetan Student", role: "student" }); // used only by calendar.spec.ts
  await seedCalendar();
  await seedLogin({ email: "repeat-admin@example.com", name: "Reena Admin", role: "admin" }); // used only by repeating-classes.spec.ts
  await seedLogin({ email: "repeat-teacher@example.com", name: "Raman Repeat", role: "teacher" }); // used only by repeating-classes.spec.ts
  await seedRepeats();
  await seedLogin({ email: "fees-admin@example.com", name: "Farah Admin", role: "admin" }); // used only by instalments.spec.ts
  await seedLogin({ email: "fees-student@example.com", name: "Falak Student", role: "student" }); // used only by instalments.spec.ts
  await seedLateFees();
  await seedLogin({ email: "plan-admin@example.com", name: "Pia Admin", role: "admin" }); // used only by study-plan.spec.ts
  await seedLogin({ email: "plan-teacher@example.com", name: "Param Teacher", role: "teacher" }); // used only by study-plan.spec.ts
  await seedLogin({ email: "plan-course@example.com", name: "Prabh Course", role: "student" }); // used only by study-plan.spec.ts
  await seedLogin({ email: "plan-series@example.com", name: "Pavni Series", role: "student" }); // used only by study-plan.spec.ts
  await seedStudyPlan();
  // For courses.spec.ts: a syllabus with class headings and typed numbers.
  const maths = await Subject.findOne({ name: "Mathematics" }).lean();
  await Course.updateOne({ slug: "pau-cet-complete-course-2027", "syllabus.subject": maths!._id }, { $set: { "syllabus.$.items": ["CLASS 11 MATHEMATICS (10+1)", "1. Sets", "2. Relations and Functions", "3. Trigonometric Functions", "CLASS 12 MATHEMATICS (10+2)", "1. Matrices", "2. Determinants"] } });
  await addFreeVideos();
  await disconnectDB();

  // Never use real SMTP in e2e runs: emails go to the dev outbox instead.
  // Likewise uploads go to a throwaway folder, never to R2.
  // These must be empty, not missing: Next fills in anything missing from .env.local, which may hold the real ones.
  const noRealServices = { SMTP_USER: "", SMTP_PASS: "", R2_ACCOUNT_ID: "", R2_ACCESS_KEY_ID: "", R2_SECRET_ACCESS_KEY: "", R2_BUCKET: "" };
  const storageDir = mkdtempSync(path.join(tmpdir(), "aimers-e2e-storage-"));
  const child = spawn("npx", ["next", "dev", "--port", "3100"], {
    stdio: "inherit",
    env: {
      ...process.env,
      ...noRealServices,
      MONGODB_URI: uri,
      NEXT_PUBLIC_SITE_URL: "http://localhost:3100",
      BETTER_AUTH_SECRET: "e2e-secret-e2e-secret-e2e-secret-1234",
      BETTER_AUTH_URL: "http://localhost:3100",
      OTP_IP_HOURLY_LIMIT: "100000",
      ENQUIRY_IP_HOURLY_LIMIT: "100000",
      LOCAL_STORAGE_DIR: storageDir,
      CRON_SECRET: "e2e-cron-secret", // tests/e2e/helpers/outbox.ts runs the scheduler to send queued email
    },
  });

  const shutdown = async (code = 0) => {
    child.kill("SIGTERM");
    await mongod.stop();
    rmSync(storageDir, { recursive: true, force: true });
    process.exit(code);
  };
  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());
  child.on("exit", (code) => void shutdown(code ?? 0));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
