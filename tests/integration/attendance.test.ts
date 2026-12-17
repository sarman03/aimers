import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { examWorld } from "../helpers/exams";
import { AdminRuleError } from "@/lib/admin/errors";
import { attendanceSheet, batchAttendance, recordJoin, saveAttendance, studentAttendanceSummary, studentMarks, suggestMark } from "@/lib/classes/attendance";
import { attendanceFormAction } from "@/lib/classes/attendance-form";
import { Attendance, AuditLog, Enrolment, LiveClass } from "@/lib/db/models";
import { batchCsv, batchReport } from "@/lib/reports/batch";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const MIN = 60_000;

/** Sia is in Morning (batch a, taught by Tara); Om is in Evening (batch b). The class started `startedMinAgo` ago. */
async function world(startedMinAgo = 30, batches?: "both") {
  const w = await examWorld();
  const start = new Date(Date.now() - startedMinAgo * MIN);
  const cls = await LiveClass.create({
    title: "Cell structure", batches: batches ? [w.a._id, w.b._id] : [w.a._id], subject: w.bio._id, startAt: start, durationMin: 60,
    meetingUrl: "https://meet.google.com/abc-defg-hij",
  });
  return { ...w, cls, id: cls._id.toString(), start };
}

describe("attendance", () => {
  it("suggests present, late or absent from the first Join click", () => {
    const start = new Date("2027-01-10T10:00:00Z");
    expect(suggestMark(null, start)).toBe("absent");
    expect(suggestMark(new Date(start.getTime() - 5 * MIN), start)).toBe("present");
    expect(suggestMark(new Date(start.getTime() + 10 * MIN), start)).toBe("present");
    expect(suggestMark(new Date(start.getTime() + 11 * MIN), start)).toBe("late");
  });

  it("records joins, keeping the first click's time", async () => {
    const w = await world();
    const first = new Date(w.start.getTime() + 2 * MIN);
    await recordJoin(w.id, w.student.id, first);
    await recordJoin(w.id, w.student.id, new Date(w.start.getTime() + 20 * MIN));
    expect((await Attendance.findOne().lean())).toMatchObject({ joins: 2, firstJoinAt: first, mark: null });
    // Two clicks at the same moment make one row.
    await Promise.all([recordJoin(w.id, w.other.id), recordJoin(w.id, w.other.id)]);
    expect((await Attendance.findOne({ student: w.other.id }).lean())!.joins).toBe(2);
  });

  it("builds the sheet from the class's students, filled in from Join clicks", async () => {
    const w = await world(30, "both");
    await recordJoin(w.id, w.student.id, new Date(w.start.getTime() + 15 * MIN));
    const sheet = (await attendanceSheet(w.admin, w.id))!;
    expect(sheet.closedReason).toBeNull();
    expect(sheet.takenAt).toBeNull();
    expect(sheet.rows.map((r) => [r.name, r.batch, r.joins, r.saved, r.suggested])).toEqual([
      ["Om", "Crash: Evening", 0, null, "absent"],
      ["Sia", "Crash: Morning", 1, null, "late"],
    ]);
  });

  it("lets the class's teacher and admins in, nobody else", async () => {
    const w = await world();
    expect(await attendanceSheet(w.teacher, w.id)).not.toBeNull(); // Tara teaches batch a
    expect(await attendanceSheet(w.teacher2, w.id)).toBeNull();
    expect(await attendanceSheet(w.student, w.id)).toBeNull();
    expect(await attendanceSheet(w.admin, "nope")).toBeNull();
    await expect(saveAttendance(w.teacher2, w.id, {})).rejects.toThrow("This class");
  });

  it("can't be saved before the class starts or for a cancelled class", async () => {
    const w = await world(-30);
    expect((await attendanceSheet(w.admin, w.id))!.closedReason).toMatch(/once the class has started/);
    await expect(saveAttendance(w.admin, w.id, { [w.student.id]: "present" })).rejects.toThrow(AdminRuleError);
    await LiveClass.updateOne({ _id: w.cls._id }, { $set: { status: "cancelled", startAt: w.start.getTime() - 60 * MIN } });
    expect((await attendanceSheet(w.admin, w.id))!.closedReason).toMatch(/cancelled/);
  });

  it("saves a mark for every student, and saving again replaces them", async () => {
    const w = await world(30, "both");
    await expect(saveAttendance(w.teacher2, w.id, {})).rejects.toThrow();
    await expect(saveAttendance(w.admin, w.id, { [w.student.id]: "present" })).rejects.toThrow(/Om/); // Om has no mark
    await expect(saveAttendance(w.admin, w.id, { [w.student.id]: "present", [w.other.id]: "absent", [w.teacher.id]: "present" })).rejects.toThrow(/no longer in the class/);

    expect(await saveAttendance(w.admin, w.id, { [w.student.id]: "present", [w.other.id]: "absent" })).toEqual({ present: 1, late: 0, absent: 1 });
    let sheet = (await attendanceSheet(w.admin, w.id))!;
    expect(sheet.takenBy).toBe("Asha");
    expect(sheet.rows.map((r) => r.saved)).toEqual(["absent", "present"]);
    expect((await LiveClass.findById(w.id).lean())!.attendanceTakenAt).not.toBeNull();
    expect(await AuditLog.countDocuments({ action: "live_class.attendance" })).toBe(1);

    await saveAttendance(w.admin, w.id, { [w.student.id]: "late", [w.other.id]: "present" });
    sheet = (await attendanceSheet(w.admin, w.id))!;
    expect(sheet.rows.map((r) => r.saved)).toEqual(["present", "late"]);
    expect(await Attendance.countDocuments()).toBe(2);
  });

  it("a Join click after the sheet was saved as absent still records when they joined", async () => {
    const w = await world();
    await saveAttendance(w.admin, w.id, { [w.student.id]: "absent" });
    const at = new Date();
    await recordJoin(w.id, w.student.id, at);
    const row = (await attendanceSheet(w.admin, w.id))!.rows[0];
    expect(row).toMatchObject({ saved: "absent", joins: 1, firstJoinAt: at.toISOString(), suggested: "late" });
  });

  it("keeps students whose access ended after the class, and leaves out students who joined the batch later", async () => {
    const w = await world();
    await Enrolment.updateOne({ student: w.student.id }, { $set: { status: "expired", validUntil: new Date() } });
    expect((await attendanceSheet(w.admin, w.id))!.rows.map((r) => r.name)).toEqual(["Sia"]);
    await Enrolment.updateOne({ student: w.student.id }, { $set: { validFrom: new Date(Date.now() + 60 * MIN) } });
    expect((await attendanceSheet(w.admin, w.id))!.rows).toEqual([]);
  });

  it("reads the form's radio buttons", async () => {
    const w = await world();
    const fd = new FormData();
    fd.set("id", w.id);
    expect(await attendanceFormAction(w.teacher, fd)).toEqual({ error: "Choose present, late or absent for Sia." });
    fd.set(`mark_${w.student.id}`, "late");
    fd.set("mark_junk", "maybe");
    expect(await attendanceFormAction(w.teacher, fd)).toMatchObject({ ok: true, message: "Attendance saved: 0 present, 1 late, 0 absent." });
  });

  it("shows students their marks and attendance rate, and batches their totals", async () => {
    const w = await world(120);
    await Enrolment.updateMany({}, { $set: { validFrom: new Date(Date.now() - 86_400_000) } }); // enrolled before the first class
    const second = await LiveClass.create({
      title: "Genetics", batches: [w.a._id], subject: w.bio._id, startAt: new Date(Date.now() - 30 * MIN), durationMin: 60, meetingUrl: "https://x.y/z",
    });
    const third = await LiveClass.create({
      title: "Later", batches: [w.a._id], subject: w.bio._id, startAt: new Date(Date.now() - 10 * MIN), durationMin: 60, meetingUrl: "https://x.y/z",
    });
    await recordJoin(third._id.toString(), w.student.id);
    await saveAttendance(w.admin, w.id, { [w.student.id]: "present" });
    await saveAttendance(w.teacher, second._id.toString(), { [w.student.id]: "absent" });

    const marks = await studentMarks(w.student.id, [w.id, second._id.toString(), third._id.toString()]);
    expect([w.id, second._id.toString(), third._id.toString()].map((id) => marks.get(id))).toEqual(["present", "absent", "joined"]);
    expect(await studentAttendanceSummary(w.student.id)).toEqual({ present: 1, late: 0, absent: 1, marked: 2, attended: 1, rate: 50 });
    expect(await studentAttendanceSummary(w.other.id)).toMatchObject({ marked: 0, rate: null });

    const b = await batchAttendance(w.a._id, [new mongoose.Types.ObjectId(w.student.id)]);
    expect(b.classes).toBe(2);
    expect(b.byStudent.get(w.student.id)).toMatchObject({ attended: 1, marked: 2, rate: 50 });

    const r = (await batchReport(w.teacher, w.a._id.toString(), { lastN: 3, below: 40 }))!;
    expect(r.attendance.classes).toBe(2);
    expect(r.attendance.rows.map((x) => [x.student.name, x.summary?.rate ?? null])).toEqual([["Sia", 50]]);
    expect(batchCsv(r).split("\r\n")[1]).toBe('"Sia","s@x.com","Active","","1","0","1","50"');
  });
});
