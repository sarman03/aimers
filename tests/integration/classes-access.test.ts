import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { Announcement, Batch, Course, Enrolment, ExamCategory, Faculty, LiveClass, Subject, TeacherAssignment } from "@/lib/db/models";
import { canJoin } from "@/lib/classes/access";
import { joinWindow } from "@/lib/classes/status";
import { listStudentClasses, nextClassForStudent } from "@/lib/classes/student";
import { listStudentAnnouncements } from "@/lib/dashboard/announcements";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const MIN = 60_000;
const DAY = 86_400_000;
const URL_ = "https://meet.google.com/abc-defg-hij";

async function setup() {
  const cat = await ExamCategory.create({ name: "PAU CET", shortName: "PAU CET", slug: "pau-cet" });
  const course = await Course.create({ title: "Crash", slug: "crash", examCategory: cat._id, price: 1 });
  const [a, b] = await Batch.create([{ course: course._id, name: "Morning", startDate: new Date() }, { course: course._id, name: "Evening", startDate: new Date() }]);
  const subject = await Subject.create({ name: "Biology" });
  const faculty = await Faculty.create({ name: "Armaan Sood", slug: "armaan" });
  const users = mongoose.connection.db!.collection("users");
  const ins = async (doc: Record<string, unknown>) => (await users.insertOne(doc)).insertedId.toString();
  const student = await ins({ email: "s@x.com", name: "S", role: "student" });
  const other = await ins({ email: "o@x.com", name: "O", role: "student" });
  const teacher = await ins({ email: "t@x.com", name: "T", role: "teacher", faculty: faculty._id });
  const teacher2 = await ins({ email: "t2@x.com", name: "T2", role: "teacher" });
  await Enrolment.create({ student, course: course._id, batch: a._id, validFrom: new Date(), validUntil: new Date(Date.now() + 30 * DAY), source: "offline" });
  await Enrolment.create({ student: other, course: course._id, batch: b._id, validFrom: new Date(), validUntil: new Date(Date.now() + 30 * DAY), source: "offline" });
  const mk = (startIn: number, over: Record<string, unknown> = {}) =>
    LiveClass.create({ title: "C", batches: [a._id], subject: subject._id, teacher: faculty._id, startAt: new Date(Date.now() + startIn), durationMin: 60, meetingUrl: URL_, ...over });
  return { a, b, student, other, teacher, teacher2, mk };
}

describe("joining classes", () => {
  it("opens 15 minutes before the start and closes at the end", () => {
    const start = new Date("2027-01-10T04:00:00Z");
    const c = { startAt: start, durationMin: 60, status: "scheduled" };
    expect(joinWindow(c, new Date(start.getTime() - 15 * MIN - 1))).toBe("early");
    expect(joinWindow(c, new Date(start.getTime() - 15 * MIN))).toBe("open");
    expect(joinWindow(c, new Date(start.getTime() + 59 * MIN))).toBe("open");
    expect(joinWindow(c, new Date(start.getTime() + 60 * MIN))).toBe("ended");
    expect(joinWindow({ ...c, status: "cancelled" }, start)).toBe("cancelled");
  });

  it("lets only enrolled students in, and only during the window", async () => {
    const s = await setup();
    const now = await s.mk(5 * MIN);
    const later = await s.mk(DAY);
    const student = { id: s.student, role: "student" as const };
    expect(await canJoin(student, now._id.toString())).toEqual({ ok: true, url: URL_ });
    expect(await canJoin(student, later._id.toString())).toMatchObject({ ok: false, reason: "early" });
    expect(await canJoin({ id: s.other, role: "student" }, now._id.toString())).toEqual({ ok: false, reason: "forbidden" });
    expect(await canJoin(student, "nope")).toEqual({ ok: false, reason: "not_found" });

    await Enrolment.updateOne({ student: s.student }, { $set: { status: "suspended" } });
    expect(await canJoin(student, now._id.toString())).toEqual({ ok: false, reason: "forbidden" });
    await Enrolment.updateOne({ student: s.student }, { $set: { status: "active", validUntil: new Date(Date.now() - 1000) } });
    expect(await canJoin(student, now._id.toString())).toEqual({ ok: false, reason: "forbidden" });
  });

  it("refuses cancelled and finished classes", async () => {
    const s = await setup();
    const cancelled = await s.mk(5 * MIN, { status: "cancelled" });
    const over = await s.mk(-2 * 60 * MIN);
    expect(await canJoin({ id: s.student, role: "student" }, cancelled._id.toString())).toEqual({ ok: false, reason: "cancelled" });
    expect(await canJoin({ id: s.student, role: "student" }, over._id.toString())).toEqual({ ok: false, reason: "ended" });
    expect(await canJoin({ id: "x", role: "admin" }, cancelled._id.toString())).toMatchObject({ ok: false, reason: "cancelled" });
  });

  it("lets a teacher into their own classes at any time before the end", async () => {
    const s = await setup();
    const later = await s.mk(DAY);
    expect(await canJoin({ id: s.teacher, role: "teacher" }, later._id.toString())).toEqual({ ok: true, url: URL_ });
    expect(await canJoin({ id: s.teacher2, role: "teacher" }, later._id.toString())).toEqual({ ok: false, reason: "forbidden" });
    await TeacherAssignment.create({ teacher: s.teacher2, batch: s.a._id, subjects: [] });
    expect(await canJoin({ id: s.teacher2, role: "teacher" }, later._id.toString())).toMatchObject({ ok: true });
  });
});

describe("student dashboard data", () => {
  it("lists their batches' classes without the meeting link", async () => {
    const s = await setup();
    await s.mk(DAY);
    await s.mk(2 * DAY, { status: "cancelled" });
    await s.mk(-3 * DAY);
    await LiveClass.create({ title: "Other batch", batches: [s.b._id], subject: (await Subject.findOne())!._id, startAt: new Date(Date.now() + DAY), durationMin: 60, meetingUrl: URL_ });
    const upcoming = await listStudentClasses(s.student, "upcoming");
    expect(upcoming).toHaveLength(2);
    expect(JSON.stringify(upcoming)).not.toContain("meet.google.com");
    expect(upcoming[0]).toMatchObject({ subject: "Biology", teacher: "Armaan Sood", batches: ["Crash: Morning"] });
    expect(await listStudentClasses(s.student, "past")).toHaveLength(1);
    expect((await nextClassForStudent(s.student))!.status).toBe("scheduled");
    expect(await listStudentClasses(s.teacher, "upcoming")).toEqual([]);
  });

  it("shows announcements for everyone, all students and their own batches only", async () => {
    const s = await setup();
    const base = { publishAt: new Date(Date.now() - MIN) };
    await Announcement.create([
      { ...base, title: "Public", audience: "public" },
      { ...base, title: "All students", audience: "all_students", pinned: true },
      { ...base, title: "Morning batch", audience: "batches", batches: [s.a._id] },
      { ...base, title: "Evening batch", audience: "batches", batches: [s.b._id] },
      { ...base, title: "Expired", audience: "all_students", expiresAt: new Date(Date.now() - 1000) },
      { title: "Scheduled", audience: "all_students", publishAt: new Date(Date.now() + DAY) },
    ]);
    const titles = (await listStudentAnnouncements(s.student)).map((a) => a.title);
    expect(titles[0]).toBe("All students");
    expect(titles.sort()).toEqual(["All students", "Morning batch", "Public"]);
    expect((await listStudentAnnouncements(s.student, 2)).length).toBe(2);
  });
});

describe("teacher dashboard data", () => {
  it("shows a teacher their own and their batches' classes, with batch student counts", async () => {
    const { listTeacherClasses, teacherBatches } = await import("@/lib/classes/teacher");
    const s = await setup();
    await s.mk(DAY); // taught by the teacher's faculty profile, batch A
    await LiveClass.create({ title: "Evening", batches: [s.b._id], subject: (await Subject.findOne())!._id, startAt: new Date(Date.now() + DAY), durationMin: 60, meetingUrl: URL_ });
    expect((await listTeacherClasses(s.teacher, "upcoming")).map((c) => c.title)).toEqual(["C"]);
    expect(await listTeacherClasses(s.teacher2, "upcoming")).toEqual([]);
    await TeacherAssignment.create({ teacher: s.teacher2, batch: s.b._id, subjects: [(await Subject.findOne())!._id] });
    expect((await listTeacherClasses(s.teacher2, "upcoming")).map((c) => c.title)).toEqual(["Evening"]);
    expect(JSON.stringify(await listTeacherClasses(s.teacher, "upcoming"))).not.toContain("meet.google.com");
    expect(await teacherBatches(s.teacher2)).toEqual([{ id: s.b._id.toString(), label: "Crash: Evening", subjects: ["Biology"], activeStudents: 1 }]);
  });
});
