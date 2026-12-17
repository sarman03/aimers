import type { Actor } from "@/lib/admin/actor";
import { toFormError, type AdminFormState } from "@/lib/admin/form-data";
import { ATTENDANCE_MARKS, type AttendanceMark } from "@/lib/db/models";
import { saveAttendance } from "./attendance";

const PREFIX = "mark_";
const isMark = (v: unknown): v is AttendanceMark => typeof v === "string" && (ATTENDANCE_MARKS as readonly string[]).includes(v);

/** Reads `mark_<studentId>` radio values and saves the sheet. Shared by the teacher and admin actions. */
export async function attendanceFormAction(actor: Actor, fd: FormData): Promise<AdminFormState> {
  const id = String(fd.get("id") ?? "");
  const marks: Record<string, AttendanceMark> = {};
  for (const [key, value] of fd.entries()) {
    if (key.startsWith(PREFIX) && isMark(value)) marks[key.slice(PREFIX.length)] = value;
  }
  try {
    const c = await saveAttendance(actor, id, marks);
    return { ok: true, at: Date.now(), message: `Attendance saved: ${c.present} present, ${c.late} late, ${c.absent} absent.` };
  } catch (err) {
    return toFormError(err);
  }
}
