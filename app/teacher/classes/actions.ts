"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { rescheduleSchema } from "@/lib/admin/classes/classes";
import { formValues, invalid, toFormError, type AdminFormState } from "@/lib/admin/form-data";
import { CACHE_TAGS } from "@/lib/content/cache-tags";
import { calendarReturn } from "@/lib/calendar/range";
import { requireRole } from "@/lib/auth/session";
import { attendanceFormAction } from "@/lib/classes/attendance-form";
import { parseRepeat, scopeOf } from "@/lib/classes/series";
import { declineSchema, requestClasses, teacherCancel, teacherClassSchema, teacherReschedule } from "@/lib/classes/requests";

const teacher = async () => {
  const user = await requireRole(["teacher"], "/teacher/classes");
  return { id: user.id, role: user.role };
};

export async function saveAttendanceAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const state = await attendanceFormAction(await teacher(), fd);
  if (state.ok) refresh();
  return state;
}

export async function requestClassAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await teacher();
  const values = formValues(fd, ["batches", "days"]);
  const parsed = teacherClassSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error);
  let made: { id: string; count: number; skipped: number };
  try {
    made = await requestClasses({ ...parsed.data, allowClash: false }, parseRepeat(values, parsed.data.startAt), actor);
  } catch (err) {
    return toFormError(err);
  }
  redirect(`/teacher/classes/${made.id}?done=${made.count > 1 ? `series_requested&n=${made.count}-${made.skipped}` : "class_requested"}`);
}

export async function teacherRescheduleAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await teacher();
  const parsed = rescheduleSchema.safeParse(formValues(fd));
  if (!parsed.success) return invalid(parsed.error);
  let emailed: number;
  try {
    ({ emailed } = await teacherReschedule(String(fd.get("id")), parsed.data, actor, scopeOf(fd.get("scope"))));
  } catch (err) {
    return toFormError(err);
  }
  updateTag(CACHE_TAGS.schedule); // the course page lists classes
  const back = calendarReturn(fd.get("returnTo"), "/teacher/calendar", emailed > 0 ? "rescheduled" : "time_changed");
  if (back) redirect(back);
  refresh();
  return { ok: true, at: Date.now(), message: emailed > 0 ? "Moved. Students and the admin are being told." : "Moved. The admin has been told." };
}

export async function teacherCancelAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await teacher();
  const parsed = declineSchema.safeParse(formValues(fd));
  if (!parsed.success) return invalid(parsed.error);
  try {
    await teacherCancel(String(fd.get("id")), parsed.data, actor, scopeOf(fd.get("scope")));
  } catch (err) {
    return toFormError(err);
  }
  updateTag(CACHE_TAGS.schedule); // the course page lists classes
  redirect(calendarReturn(fd.get("returnTo"), "/teacher/calendar", "class_withdrawn") ?? "/teacher/classes?done=class_withdrawn");
}
