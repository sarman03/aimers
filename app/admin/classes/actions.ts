"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { adminActor } from "@/lib/admin/actor";
import { cancelClass, cancelSchema, classSchema, classUpdateSchema, createClass, deleteClass, rescheduleClass, rescheduleSchema, updateClass } from "@/lib/admin/classes/classes";
import { formValues, invalid, toFormError, type AdminFormState } from "@/lib/admin/form-data";
import { attendanceFormAction } from "@/lib/classes/attendance-form";
import { approveClass, declineClass, declineSchema } from "@/lib/classes/requests";
import { calendarReturn } from "@/lib/calendar/range";
import { checkbox } from "@/lib/admin/form-data";

/** Changes made from the calendar's side panel go back to the calendar. */
const toCalendar = (fd: FormData, done: string) => calendarReturn(fd.get("returnTo"), "/admin/calendar", done);

const told = (n: number) => (n === 0 ? "No enrolled students to email." : n === 1 ? "An email to 1 student is on its way." : `Emails to ${n} students are on their way.`);

export async function saveClassAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const id = fd.get("id") ? String(fd.get("id")) : null;
  const values = formValues(fd, ["batches"]);
  let created: string | null = null;
  try {
    if (id) {
      const parsed = classUpdateSchema.safeParse(values);
      if (!parsed.success) return invalid(parsed.error);
      await updateClass(id, parsed.data, actor);
    } else {
      const parsed = classSchema.safeParse(values);
      if (!parsed.success) return invalid(parsed.error);
      created = await createClass(parsed.data, actor);
    }
  } catch (err) {
    return toFormError(err);
  }
  if (created) redirect(`/admin/classes/${created}?done=created`);
  refresh();
  return { ok: true, at: Date.now(), message: "Saved." };
}

export async function rescheduleClassAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const parsed = rescheduleSchema.safeParse(formValues(fd));
  if (!parsed.success) return invalid(parsed.error);
  let emailed: number;
  try {
    ({ emailed } = await rescheduleClass(String(fd.get("id")), parsed.data, actor));
  } catch (err) {
    return toFormError(err);
  }
  const back = toCalendar(fd, "rescheduled");
  if (back) redirect(back);
  refresh();
  return { ok: true, at: Date.now(), message: `Rescheduled. A notice is on their dashboards. ${told(emailed)}` };
}

export async function cancelClassAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const parsed = cancelSchema.safeParse(formValues(fd));
  if (!parsed.success) return invalid(parsed.error);
  const id = String(fd.get("id"));
  let emailed: number;
  try {
    ({ emailed } = await cancelClass(id, parsed.data, actor));
  } catch (err) {
    return toFormError(err);
  }
  redirect(toCalendar(fd, "cancelled") ?? `/admin/classes/${id}?done=cancelled&emailed=${emailed}`);
}

export async function deleteClassAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  try {
    await deleteClass(String(fd.get("id")), actor);
  } catch (err) {
    return toFormError(err);
  }
  redirect("/admin/classes?done=deleted");
}

export async function approveClassAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const id = String(fd.get("id"));
  try {
    await approveClass(id, { allowClash: checkbox.parse(fd.get("allowClash") ?? undefined) }, actor);
  } catch (err) {
    return toFormError(err);
  }
  redirect(toCalendar(fd, "class_approved") ?? `/admin/classes/${id}?done=class_approved`);
}

export async function declineClassAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const parsed = declineSchema.safeParse(formValues(fd));
  if (!parsed.success) return invalid(parsed.error);
  const id = String(fd.get("id"));
  try {
    await declineClass(id, parsed.data, actor);
  } catch (err) {
    return toFormError(err);
  }
  redirect(toCalendar(fd, "class_declined") ?? `/admin/classes/${id}?done=class_declined`);
}

export async function saveAttendanceAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const state = await attendanceFormAction(await adminActor(), fd);
  if (state.ok) refresh();
  return state;
}
