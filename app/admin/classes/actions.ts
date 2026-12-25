"use server";

import mongoose from "mongoose";
import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { adminActor } from "@/lib/admin/actor";
import { cancelSchema, classSchema, classUpdateSchema, createClass, deleteClass, rescheduleSchema } from "@/lib/admin/classes/classes";
import { formValues, invalid, toFormError, type AdminFormState } from "@/lib/admin/form-data";
import { attendanceFormAction } from "@/lib/classes/attendance-form";
import { approveClass, declineClass, declineSchema } from "@/lib/classes/requests";
import { cancelSeries, createSeries, parseRepeat, rescheduleSeries, scopeOf, updateSeries } from "@/lib/classes/series";
import { CACHE_TAGS } from "@/lib/content/cache-tags";
import { calendarReturn } from "@/lib/calendar/range";
import { checkbox } from "@/lib/admin/form-data";

/** Changes made from the calendar's side panel go back to the calendar. */
const toCalendar = (fd: FormData, done: string) => calendarReturn(fd.get("returnTo"), "/admin/calendar", done);

const told = (n: number) => (n === 0 ? "No enrolled students to email." : n === 1 ? "An email to 1 student is on its way." : `Emails to ${n} students are on their way.`);

export async function saveClassAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const id = fd.get("id") ? String(fd.get("id")) : null;
  const values = formValues(fd, ["batches", "days"]);
  let created: string | null = null;
  let done = "created";
  let saved = 1;
  try {
    if (id) {
      const parsed = classUpdateSchema.safeParse(values);
      if (!parsed.success) return invalid(parsed.error);
      saved = await updateSeries(id, parsed.data, scopeOf(fd.get("scope")), actor);
    } else {
      const parsed = classSchema.safeParse(values);
      if (!parsed.success) return invalid(parsed.error);
      const repeat = parseRepeat(values, parsed.data.startAt);
      if (repeat) {
        const { classes, skipped } = await createSeries(parsed.data, repeat, actor, { teacher: parsed.data.teacherId ? new mongoose.Types.ObjectId(parsed.data.teacherId) : null, approval: "approved" });
        created = classes[0]._id.toString();
        done = `series_created&n=${classes.length}-${skipped}`;
      } else created = await createClass(parsed.data, actor);
    }
  } catch (err) {
    return toFormError(err);
  }
  updateTag(CACHE_TAGS.schedule); // the course page lists classes
  if (created) redirect(`/admin/classes/${created}?done=${done}`);
  refresh();
  return { ok: true, at: Date.now(), message: saved === 0 ? "Nothing was changed." : saved > 1 ? `Saved in ${saved} classes.` : "Saved." };
}

export async function rescheduleClassAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const parsed = rescheduleSchema.safeParse(formValues(fd));
  if (!parsed.success) return invalid(parsed.error);
  let emailed: number;
  let many: boolean;
  try {
    const r = await rescheduleSeries(String(fd.get("id")), parsed.data, scopeOf(fd.get("scope")), actor);
    ({ emailed } = r);
    many = r.changed.length > 1;
  } catch (err) {
    return toFormError(err);
  }
  updateTag(CACHE_TAGS.schedule); // the course page lists classes
  const back = toCalendar(fd, many ? "series_rescheduled" : "rescheduled");
  if (back) redirect(back);
  refresh();
  return { ok: true, at: Date.now(), message: `${many ? "All moved" : "Rescheduled"}. A notice is on their dashboards. ${told(emailed)}` };
}

export async function cancelClassAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const parsed = cancelSchema.safeParse(formValues(fd));
  if (!parsed.success) return invalid(parsed.error);
  const id = String(fd.get("id"));
  let emailed: number;
  let done: string;
  try {
    const r = await cancelSeries(id, parsed.data, scopeOf(fd.get("scope")), actor);
    ({ emailed } = r);
    done = r.changed.length > 1 ? "series_cancelled" : "cancelled";
  } catch (err) {
    return toFormError(err);
  }
  updateTag(CACHE_TAGS.schedule); // the course page lists classes
  redirect(toCalendar(fd, done) ?? `/admin/classes/${id}?done=${done}&emailed=${emailed}`);
}

export async function deleteClassAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  try {
    await deleteClass(String(fd.get("id")), actor);
  } catch (err) {
    return toFormError(err);
  }
  updateTag(CACHE_TAGS.schedule); // the course page lists classes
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
  updateTag(CACHE_TAGS.schedule); // the course page lists classes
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
  updateTag(CACHE_TAGS.schedule); // the course page lists classes
  redirect(toCalendar(fd, "class_declined") ?? `/admin/classes/${id}?done=class_declined`);
}

export async function saveAttendanceAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const state = await attendanceFormAction(await adminActor(), fd);
  if (state.ok) refresh();
  return state;
}
