"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { adminActor } from "@/lib/admin/actor";
import { formValues, invalid, toFormError, type AdminFormState } from "@/lib/admin/form-data";
import { assignmentSchema, createTeacher, removeAssignment, saveAssignment, setTeacherStatus, teacherSchema, updateTeacher } from "@/lib/admin/teachers/teachers";

export async function saveTeacherAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const parsed = teacherSchema.safeParse(formValues(fd));
  if (!parsed.success) return invalid(parsed.error);
  const id = fd.get("id") ? String(fd.get("id")) : null;
  let created: string | null = null;
  try {
    if (id) await updateTeacher(id, parsed.data, actor);
    else created = await createTeacher(parsed.data, actor);
  } catch (err) {
    return toFormError(err);
  }
  if (created) redirect(`/admin/teachers/${created}?done=created`);
  refresh();
  return { ok: true, at: Date.now(), message: "Saved." };
}

export async function saveAssignmentAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const parsed = assignmentSchema.safeParse(formValues(fd, ["subjects"]));
  if (!parsed.success) return invalid(parsed.error);
  try {
    await saveAssignment(String(fd.get("teacherId")), parsed.data, actor);
  } catch (err) {
    return toFormError(err);
  }
  refresh();
  return { ok: true, at: Date.now(), message: "Batch assignment saved." };
}

export async function removeAssignmentAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  try {
    await removeAssignment(String(fd.get("id")), actor);
  } catch (err) {
    return toFormError(err);
  }
  refresh();
  return { ok: true, at: Date.now() };
}

export async function setTeacherStatusAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const status = fd.get("status") === "suspended" ? "suspended" : "active";
  try {
    await setTeacherStatus(String(fd.get("id")), status, actor);
  } catch (err) {
    return toFormError(err);
  }
  refresh();
  return { ok: true, at: Date.now(), message: status === "suspended" ? "Login suspended and signed out." : "Login reactivated." };
}
