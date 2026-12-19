"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { adminActor } from "@/lib/admin/actor";
import { formValues, invalid, toFormError, type AdminFormState } from "@/lib/admin/form-data";
import {
  assignmentSchema, deleteTeacherProfile, getTeacherPerson, removeAssignment, saveAssignment, saveTeacherPerson, setTeacherStatus, teacherProfileSchema,
} from "@/lib/admin/teachers/teachers";
import { CACHE_TAGS } from "@/lib/content/cache-tags";
import { deleteImageByUrl, ImageError, imageFromForm } from "@/lib/media/images";

export async function saveTeacherAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const parsed = teacherProfileSchema.safeParse(formValues(fd));
  if (!parsed.success) return invalid(parsed.error);
  const id = String(fd.get("id") ?? "") || null;
  const current = id ? ((await getTeacherPerson(id))?.profile?.photo ?? null) : null;

  let image;
  try {
    image = await imageFromForm(fd, "photo", current, { maxEdge: 800, actorId: actor.id });
  } catch (err) {
    if (err instanceof ImageError) return { error: "Please correct the highlighted fields.", fieldErrors: { photo: err.message } };
    throw err;
  }

  let saved: string;
  try {
    saved = await saveTeacherPerson(id, parsed.data, image.url, actor);
  } catch (err) {
    await deleteImageByUrl(image.uploaded);
    return toFormError(err);
  }
  await deleteImageByUrl(image.replaced);
  updateTag(CACHE_TAGS.people);
  // A new teacher opens on their own page, ready for batches to be assigned.
  redirect(id ? "/admin/teachers?done=saved" : `/admin/teachers/${saved}?done=created`);
}

export async function deleteTeacherProfileAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  try {
    await deleteTeacherProfile(String(fd.get("id")), actor);
  } catch (err) {
    return toFormError(err);
  }
  updateTag(CACHE_TAGS.people);
  redirect("/admin/teachers?done=deleted");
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
