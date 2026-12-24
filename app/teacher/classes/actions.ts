"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { rescheduleSchema } from "@/lib/admin/classes/classes";
import { formValues, invalid, toFormError, type AdminFormState } from "@/lib/admin/form-data";
import { calendarReturn } from "@/lib/calendar/range";
import { requireRole } from "@/lib/auth/session";
import { attendanceFormAction } from "@/lib/classes/attendance-form";
import { declineSchema, requestClass, teacherCancel, teacherClassSchema, teacherReschedule } from "@/lib/classes/requests";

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
  const parsed = teacherClassSchema.safeParse(formValues(fd, ["batches"]));
  if (!parsed.success) return invalid(parsed.error);
  let id: string;
  try {
    id = await requestClass({ ...parsed.data, allowClash: false }, actor);
  } catch (err) {
    return toFormError(err);
  }
  redirect(`/teacher/classes/${id}?done=class_requested`);
}

export async function teacherRescheduleAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await teacher();
  const parsed = rescheduleSchema.safeParse(formValues(fd));
  if (!parsed.success) return invalid(parsed.error);
  let emailed: number;
  try {
    ({ emailed } = await teacherReschedule(String(fd.get("id")), parsed.data, actor));
  } catch (err) {
    return toFormError(err);
  }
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
    await teacherCancel(String(fd.get("id")), parsed.data, actor);
  } catch (err) {
    return toFormError(err);
  }
  redirect(calendarReturn(fd.get("returnTo"), "/teacher/calendar", "class_withdrawn") ?? "/teacher/classes?done=class_withdrawn");
}
