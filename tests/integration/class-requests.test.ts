import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { examWorld } from "../helpers/exams";
import { toDateTimeInput } from "@/lib/admin/dates";
import { AdminRuleError, FieldError } from "@/lib/admin/errors";
import { classSchema, countPendingClasses, createClass, getClassAdmin, rescheduleSchema } from "@/lib/admin/classes/classes";
import { canJoin } from "@/lib/classes/access";
import { findClash } from "@/lib/classes/clash";
import { queueClassReminders } from "@/lib/classes/reminders";
import { approveClass, declineClass, requestClass, teacherCancel, teacherReschedule } from "@/lib/classes/requests";
import { listClassesForBatches } from "@/lib/classes/student";
import { EmailQueue, Faculty, LiveClass, TeacherAssignment } from "@/lib/db/models";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const at = (ms: number) => toDateTimeInput(new Date(Date.now() + ms));

/** Tara teaches Biology in Morning (batch a) and has a faculty profile. */
async function world() {
  const w = await examWorld();
  const faculty = await Faculty.create({ name: "Tara Kaur", slug: "tara" });
  await mongoose.connection.db!.collection("users").updateOne({ _id: new mongoose.Types.ObjectId(w.teacher.id) }, { $set: { faculty: faculty._id } });
  const form = (over: Record<string, unknown> = {}) =>
    classSchema.parse({
      title: "Cell structure", batches: [w.a._id.toString()], subjectId: w.bio._id.toString(), chapterId: "", topicId: "", teacherId: "",
      platform: "google_meet", meetingUrl: "https://meet.google.com/abc-defg-hij", notes: "", startAt: at(DAY), durationMin: "60", ...over,
    });
  return { ...w, faculty, form };
}

const mails = (kind: "team_class" | "class_decision") => EmailQueue.find({ kind }).lean();

describe("classes a teacher schedules", () => {
  it("only for the teacher's own batches and subjects", async () => {
    const w = await world();
    await expect(requestClass(w.form({ batches: [w.b._id.toString()] }), w.teacher)).rejects.toThrow(FieldError);
    await expect(requestClass(w.form({ subjectId: w.chem._id.toString() }), w.teacher)).rejects.toThrow(FieldError);
    await expect(requestClass(w.form(), w.teacher2)).rejects.toThrow(FieldError);
  });

  it("waits for the admin, who is emailed who asked; students don't see it until it is approved", async () => {
    const w = await world();
    const id = await requestClass(w.form(), w.teacher);
    const cls = await LiveClass.findById(id).lean();
    expect(cls).toMatchObject({ approval: "pending", teacher: w.faculty._id });
    expect(cls!.createdBy!.toString()).toBe(w.teacher.id);
    expect(await countPendingClasses()).toBe(1);
    expect(await getClassAdmin(id)).toMatchObject({ approval: "pending", requestedBy: "Tara" });

    const alerts = await mails("team_class");
    expect(alerts).toHaveLength(1);
    expect(alerts[0].text).toContain("Tara Kaur");
    expect(alerts[0].text).toContain("Cell structure");

    // Hidden from students, the Join link and reminders while it waits.
    expect(await listClassesForBatches([w.a._id], "upcoming")).toHaveLength(0);
    expect(await canJoin(w.student, id, new Date(cls!.startAt.getTime() - 5 * MIN))).toEqual({ ok: false, reason: "not_found" });
    expect(await queueClassReminders(new Date(cls!.startAt.getTime() - 50 * MIN))).toBe(0);

    await approveClass(id, {}, w.admin);
    expect(await countPendingClasses()).toBe(0);
    expect(await listClassesForBatches([w.a._id], "upcoming")).toHaveLength(1);
    expect((await canJoin(w.student, id, new Date(cls!.startAt.getTime() - 5 * MIN))).ok).toBe(true);
    const told = await mails("class_decision");
    expect(told.map((m) => m.to)).toEqual(["t@x.com"]);
    expect(told[0].subject).toMatch(/approved/i);
    await expect(approveClass(id, {}, w.admin)).rejects.toThrow(AdminRuleError);
  });

  it("decline tells the teacher why and frees the slot", async () => {
    const w = await world();
    const id = await requestClass(w.form(), w.teacher);
    await declineClass(id, { reason: "Exam that day" }, w.admin);
    expect(await LiveClass.findById(id).lean()).toMatchObject({ approval: "declined", declineReason: "Exam that day" });
    const told = await mails("class_decision");
    expect(told).toHaveLength(1);
    expect(told[0].text).toContain("Exam that day");
    expect(await listClassesForBatches([w.a._id], "upcoming")).toHaveLength(0);
    // The same time can be asked for again.
    await expect(requestClass(w.form(), w.teacher)).resolves.toBeTruthy();
    const input = rescheduleSchema.parse({ startAt: at(2 * DAY), durationMin: "60", reason: "" });
    await expect(teacherReschedule(id, input, w.teacher)).rejects.toThrow(AdminRuleError);
  });

  it("never overlaps another class of the same batch or the same teacher; back to back is fine", async () => {
    const w = await world();
    const start = Date.now() + DAY;
    // An admin class for Morning, 60 minutes.
    await createClass(w.form({ startAt: toDateTimeInput(new Date(start)), title: "Admin class" }), w.admin);
    await expect(requestClass(w.form({ startAt: toDateTimeInput(new Date(start + 30 * MIN)) }), w.teacher)).rejects.toThrow(/Morning already has "Admin class"/);
    await expect(requestClass(w.form({ startAt: toDateTimeInput(new Date(start - 30 * MIN)) }), w.teacher)).rejects.toThrow(AdminRuleError);
    await expect(requestClass(w.form({ startAt: toDateTimeInput(new Date(start + HOUR)) }), w.teacher)).resolves.toBeTruthy();
    await expect(requestClass(w.form({ startAt: toDateTimeInput(new Date(start - HOUR)) }), w.teacher)).resolves.toBeTruthy();

    // A pending class holds its slot too, for the admin as well (who may override).
    const later = start + 3 * DAY;
    await requestClass(w.form({ startAt: toDateTimeInput(new Date(later)), title: "Waiting" }), w.teacher);
    await expect(createClass(w.form({ startAt: toDateTimeInput(new Date(later)) }), w.admin)).rejects.toThrow(/waiting for approval/);
    await expect(createClass(w.form({ startAt: toDateTimeInput(new Date(later)), allowClash: true }), w.admin)).resolves.toBeTruthy();

    // The same teacher can't be in two batches at once.
    await TeacherAssignment.create({ teacher: w.teacher.id, batch: w.b._id, subjects: [w.bio._id] });
    const t2 = start + 5 * DAY;
    const first = await requestClass(w.form({ startAt: toDateTimeInput(new Date(t2)) }), w.teacher);
    const inB = w.form({ batches: [w.b._id.toString()], startAt: toDateTimeInput(new Date(t2 + 15 * MIN)) });
    await expect(requestClass(inB, w.teacher)).rejects.toThrow(/already teaching/);
    // A withdrawn class frees its slot.
    await teacherCancel(first, { reason: "" }, w.teacher);
    expect(await findClash({ batches: [w.b._id], startAt: new Date(t2 + 15 * MIN), durationMin: 60, teacher: w.faculty._id })).toBeNull();
    await expect(requestClass(inB, w.teacher)).resolves.toBeTruthy();
  });

  it("approval checks clashes again, and the admin may approve anyway", async () => {
    const w = await world();
    const start = Date.now() + DAY;
    const id = await requestClass(w.form({ startAt: toDateTimeInput(new Date(start)) }), w.teacher);
    await createClass(w.form({ startAt: toDateTimeInput(new Date(start)), title: "Admin class", allowClash: true }), w.admin);
    await expect(approveClass(id, {}, w.admin)).rejects.toThrow(/Admin class/);
    await approveClass(id, { allowClash: true }, w.admin);
    expect((await LiveClass.findById(id).lean())!.approval).toBe("approved");
  });

  it("the teacher moves and cancels only their own classes; the admin hears about it", async () => {
    const w = await world();
    const id = await requestClass(w.form(), w.teacher);
    const input = rescheduleSchema.parse({ startAt: at(2 * DAY), durationMin: "60", reason: "Clash with lab" });
    await expect(teacherReschedule(id, input, w.teacher2)).rejects.toThrow();
    // Still waiting: only the time changes, no student is emailed, the admin hears.
    expect(await teacherReschedule(id, input, w.teacher)).toEqual({ emailed: 0 });
    expect((await LiveClass.findById(id).lean())!.approval).toBe("pending");
    expect(await mails("team_class")).toHaveLength(2);

    await approveClass(id, {}, w.admin);
    const moved = await teacherReschedule(id, rescheduleSchema.parse({ startAt: at(3 * DAY), durationMin: "60", reason: "" }), w.teacher);
    expect(moved.emailed).toBe(1); // Sia, in Morning
    await teacherCancel(id, { reason: "Unwell" }, w.teacher);
    expect((await LiveClass.findById(id).lean())!.status).toBe("cancelled");
    const alerts = await mails("team_class");
    expect(alerts).toHaveLength(4);
    expect(alerts.at(-1)!.text).toContain("Unwell");
  });
});
