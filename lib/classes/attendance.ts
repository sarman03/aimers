import mongoose, { type Types } from "mongoose";
import type { Actor } from "@/lib/admin/actor";
import { batchLabels } from "@/lib/admin/classes/classes";
import { AdminRuleError, NotFoundError } from "@/lib/admin/errors";
import { writeAudit } from "@/lib/audit/write-audit";
import { connectDB } from "@/lib/db/connect";
import { APPROVED_CLASS, Attendance, Enrolment, LiveClass, Subject, type AttendanceMark, type LiveClassDoc } from "@/lib/db/models";
import { teachesClass } from "./access";
import { classEnd } from "./status";

const MIN = 60_000;
/** A first Join click more than this long after the start is suggested as "late". */
export const LATE_AFTER_MIN = 10;

type LeanClass = LiveClassDoc & { _id: Types.ObjectId };
const oid = (id: string) => new mongoose.Types.ObjectId(id);

/** Records a student's click on Join. The first click's time is kept; later clicks only add to the count. */
export async function recordJoin(classId: string, studentId: string, at = new Date()): Promise<void> {
  await connectDB();
  const key = { liveClass: oid(classId), student: oid(studentId) };
  try {
    await Attendance.updateOne(key, { $inc: { joins: 1 } }, { upsert: true });
  } catch (err) {
    // Two clicks at once: both tried to create the row. The other one did, so count this click on it.
    if ((err as { code?: number }).code !== 11000) throw err;
    await Attendance.updateOne(key, { $inc: { joins: 1 } });
  }
  // A row saved as "absent" before the student joined has firstJoinAt null, which $min would keep; set it explicitly.
  await Attendance.updateOne({ ...key, firstJoinAt: null }, { $set: { firstJoinAt: at } });
}

/** The suggestion for a student: joined on time → present, joined late → late, never joined → absent. */
export function suggestMark(firstJoinAt: Date | null, startAt: Date): AttendanceMark {
  if (!firstJoinAt) return "absent";
  return firstJoinAt.getTime() > startAt.getTime() + LATE_AFTER_MIN * MIN ? "late" : "present";
}

export type SheetRow = {
  studentId: string; name: string; email: string; batch: string;
  firstJoinAt: string | null; joins: number;
  /** What was saved, or null before the sheet is first saved (and for a student added since). */
  saved: AttendanceMark | null;
  suggested: AttendanceMark;
};

export type AttendanceSheet = {
  cls: { id: string; title: string; subject: string; startAt: string; endAt: string; durationMin: number; batches: string[] };
  takenAt: string | null;
  takenBy: string | null;
  /** Null when the sheet can be filled in; otherwise why not. */
  closedReason: string | null;
  rows: SheetRow[];
};

/** The class if this staff member may take its attendance: admins any class, teachers their own. Null otherwise. */
async function classForStaff(actor: Actor, classId: string): Promise<LeanClass | null> {
  if (!mongoose.isValidObjectId(classId)) return null;
  await connectDB();
  const cls = await LiveClass.findById(classId, { meetingUrl: 0 }).lean<LeanClass>();
  if (!cls) return null;
  if (actor.role === "admin") return cls;
  if (actor.role === "teacher" && (await teachesClass(actor.id, cls))) return cls;
  return null;
}

function closedReason(cls: LeanClass, now: Date): string | null {
  if (cls.status === "cancelled") return "This class was cancelled, so it has no attendance.";
  if (cls.approval === "pending") return "This class is waiting for the admin's approval.";
  if (cls.approval === "declined") return "This class was declined, so it has no attendance.";
  if (now < cls.startAt) return "You can take attendance once the class has started.";
  return null;
}

/**
 * Students expected at the class: enrolled in one of its batches while it ran (active, or since paused or expired; not
 * suspended or refunded). Students who clicked Join are always included. Returns student id → batch id.
 */
async function roster(cls: LeanClass, joined: Types.ObjectId[]): Promise<Map<string, string>> {
  const enrolments = await Enrolment.find(
    { batch: { $in: cls.batches }, status: { $in: ["active", "paused", "expired"] }, validFrom: { $lte: classEnd(cls) }, validUntil: { $gt: cls.startAt } },
    { student: 1, batch: 1 },
  ).lean();
  const out = new Map(enrolments.map((e) => [e.student.toString(), e.batch.toString()]));
  for (const s of joined) if (!out.has(s.toString())) out.set(s.toString(), "");
  return out;
}

export async function attendanceSheet(actor: Actor, classId: string, now = new Date()): Promise<AttendanceSheet | null> {
  const cls = await classForStaff(actor, classId);
  if (!cls) return null;
  const rows = await Attendance.find({ liveClass: cls._id }).lean();
  const byStudent = new Map(rows.map((r) => [r.student.toString(), r]));
  const people = await roster(cls, rows.filter((r) => r.joins > 0).map((r) => r.student));
  // A saved sheet can list a student whose enrolment has since been refunded: keep showing them.
  for (const r of rows) if (r.mark && !people.has(r.student.toString())) people.set(r.student.toString(), "");
  const ids = [...people.keys()].map(oid);
  const [users, labels, subject, takenBy] = await Promise.all([
    mongoose.connection.db!.collection("users").find({ _id: { $in: ids } }, { projection: { name: 1, email: 1 } }).toArray(),
    batchLabels(cls.batches),
    Subject.findById(cls.subject, { name: 1 }).lean(),
    cls.attendanceTakenBy ? mongoose.connection.db!.collection("users").findOne({ _id: cls.attendanceTakenBy }, { projection: { name: 1, email: 1 } }) : null,
  ]);
  const user = new Map(users.map((u) => [u._id.toString(), u]));
  return {
    cls: {
      id: cls._id.toString(), title: cls.title, subject: subject?.name ?? "",
      startAt: cls.startAt.toISOString(), endAt: classEnd(cls).toISOString(), durationMin: cls.durationMin,
      batches: cls.batches.map((b) => labels.get(b.toString()) ?? "").filter(Boolean),
    },
    takenAt: cls.attendanceTakenAt?.toISOString() ?? null,
    takenBy: takenBy ? String(takenBy.name || takenBy.email || "") : null,
    closedReason: closedReason(cls, now),
    rows: ids
      .map((id) => {
        const s = id.toString();
        const a = byStudent.get(s);
        const u = user.get(s);
        return {
          studentId: s,
          name: String(u?.name || u?.email || "Student"),
          email: String(u?.email ?? ""),
          batch: labels.get(people.get(s) ?? "") ?? "",
          firstJoinAt: a?.firstJoinAt?.toISOString() ?? null,
          joins: a?.joins ?? 0,
          saved: (a?.mark as AttendanceMark | null | undefined) ?? null,
          suggested: suggestMark(a?.firstJoinAt ?? null, cls.startAt),
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

export type AttendanceCounts = Record<AttendanceMark, number>;

/** Saves the sheet: one mark for every student on it. Saving again replaces the marks. */
export async function saveAttendance(actor: Actor, classId: string, marks: Record<string, AttendanceMark>, now = new Date()): Promise<AttendanceCounts> {
  const sheet = await attendanceSheet(actor, classId, now);
  if (!sheet) throw new NotFoundError("This class");
  if (sheet.closedReason) throw new AdminRuleError(sheet.closedReason);
  const onSheet = new Set(sheet.rows.map((r) => r.studentId));
  const unknown = Object.keys(marks).filter((id) => !onSheet.has(id));
  if (unknown.length) throw new AdminRuleError("Some students on this sheet are no longer in the class. Reload the page and try again.");
  const missing = sheet.rows.filter((r) => !marks[r.studentId]);
  if (missing.length) throw new AdminRuleError(`Choose present, late or absent for ${missing.map((r) => r.name).join(", ")}.`);

  const cls = oid(classId);
  const by = oid(actor.id);
  if (sheet.rows.length) {
    await Attendance.bulkWrite(
      sheet.rows.map((r) => ({
        updateOne: {
          filter: { liveClass: cls, student: oid(r.studentId) },
          update: { $set: { mark: marks[r.studentId], markedBy: by, markedAt: now } },
          upsert: true,
        },
      })),
    );
  }
  await LiveClass.updateOne({ _id: cls }, { $set: { attendanceTakenAt: now, attendanceTakenBy: by } });
  const counts: AttendanceCounts = { present: 0, late: 0, absent: 0 };
  for (const r of sheet.rows) counts[marks[r.studentId]] += 1;
  await writeAudit({ actorId: actor.id, actorRole: actor.role, action: "live_class.attendance", targetType: "live_class", targetId: classId, meta: counts });
  return counts;
}

/** What a student sees on a class: the saved mark, or "joined" when they clicked Join and no mark is saved yet. */
export type StudentClassMark = AttendanceMark | "joined";

export async function studentMarks(studentId: string, classIds: string[]): Promise<Map<string, StudentClassMark>> {
  if (!classIds.length) return new Map();
  await connectDB();
  const rows = await Attendance.find({ student: oid(studentId), liveClass: { $in: classIds.map(oid) } }, { liveClass: 1, mark: 1, joins: 1 }).lean();
  const out = new Map<string, StudentClassMark>();
  for (const r of rows) {
    if (r.mark) out.set(r.liveClass.toString(), r.mark as AttendanceMark);
    else if (r.joins > 0) out.set(r.liveClass.toString(), "joined");
  }
  return out;
}

export type AttendanceSummary = AttendanceCounts & { marked: number; attended: number; rate: number | null };

const summarise = (c: AttendanceCounts): AttendanceSummary => {
  const marked = c.present + c.late + c.absent;
  const attended = c.present + c.late;
  return { ...c, marked, attended, rate: marked ? Math.round((attended / marked) * 100) : null };
};

/** A student's attendance over every class whose sheet listed them. Late counts as attended. */
export async function studentAttendanceSummary(studentId: string): Promise<AttendanceSummary> {
  await connectDB();
  const rows = await Attendance.aggregate<{ _id: AttendanceMark; n: number }>([
    { $match: { student: oid(studentId), mark: { $ne: null } } },
    { $group: { _id: "$mark", n: { $sum: 1 } } },
  ]);
  const c: AttendanceCounts = { present: 0, late: 0, absent: 0 };
  for (const r of rows) c[r._id] = r.n;
  return summarise(c);
}

export type BatchAttendance = { classes: number; byStudent: Map<string, AttendanceSummary> };

/** Attendance for a batch's students over the batch's classes that have a saved sheet (cancelled ones excluded). */
export async function batchAttendance(batchId: Types.ObjectId, studentIds: Types.ObjectId[]): Promise<BatchAttendance> {
  await connectDB();
  const classes = await LiveClass.find({ ...APPROVED_CLASS, batches: batchId, status: { $ne: "cancelled" }, attendanceTakenAt: { $ne: null } }, { _id: 1 }).lean();
  const rows = classes.length
    ? await Attendance.aggregate<{ _id: { student: Types.ObjectId; mark: AttendanceMark }; n: number }>([
        { $match: { liveClass: { $in: classes.map((c) => c._id) }, student: { $in: studentIds }, mark: { $ne: null } } },
        { $group: { _id: { student: "$student", mark: "$mark" }, n: { $sum: 1 } } },
      ])
    : [];
  const counts = new Map<string, AttendanceCounts>();
  for (const r of rows) {
    const k = r._id.student.toString();
    const c = counts.get(k) ?? { present: 0, late: 0, absent: 0 };
    c[r._id.mark] += r.n;
    counts.set(k, c);
  }
  return { classes: classes.length, byStudent: new Map([...counts].map(([k, c]) => [k, summarise(c)])) };
}
