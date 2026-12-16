"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { adminActor } from "@/lib/admin/actor";
import { chapterSchema, createChapter, createTopic, deleteChapter, deleteTopic, updateChapter, updateTopic } from "@/lib/admin/catalog/chapters";
import { createSubject, deleteSubject, subjectSchema, updateSubject } from "@/lib/admin/catalog/subjects";
import { formValues, invalid, toFormError, type AdminFormState } from "@/lib/admin/form-data";
import { CACHE_TAGS } from "@/lib/content/cache-tags";

export async function saveSubject(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const parsed = subjectSchema.safeParse(formValues(fd, ["examCategories"]));
  if (!parsed.success) return invalid(parsed.error);
  const id = String(fd.get("id") ?? "");
  let newId = id;
  try {
    if (id) await updateSubject(id, parsed.data, actor);
    else newId = await createSubject(parsed.data, actor);
  } catch (err) {
    return toFormError(err);
  }
  updateTag(CACHE_TAGS.catalog); // course pages list subject names
  if (id) {
    refresh();
    return { ok: true, at: Date.now(), message: "Saved." };
  }
  redirect(`/admin/subjects/${newId}?done=created`);
}

export async function removeSubject(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  try {
    await deleteSubject(String(fd.get("id")), actor);
  } catch (err) {
    return toFormError(err);
  }
  updateTag(CACHE_TAGS.catalog);
  redirect("/admin/subjects?done=deleted");
}

/** One action for chapters and topics: kind = "chapter" | "topic"; parentId is the subject (chapter) or chapter (topic). */
export async function saveOutlineItem(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const parsed = chapterSchema.safeParse(formValues(fd));
  if (!parsed.success) return invalid(parsed.error);
  const kind = fd.get("kind") === "topic" ? "topic" : "chapter";
  const id = String(fd.get("id") ?? "");
  const parentId = String(fd.get("parentId") ?? "");
  try {
    if (kind === "chapter") {
      if (id) await updateChapter(id, parsed.data, actor);
      else await createChapter(parentId, parsed.data, actor);
    } else {
      if (id) await updateTopic(id, parsed.data, actor);
      else await createTopic(parentId, parsed.data, actor);
    }
  } catch (err) {
    return toFormError(err);
  }
  refresh();
  return { ok: true, at: Date.now(), message: id ? "Saved." : "Added." };
}

export async function removeOutlineItem(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  try {
    if (fd.get("kind") === "topic") await deleteTopic(String(fd.get("id")), actor);
    else await deleteChapter(String(fd.get("id")), actor);
  } catch (err) {
    return toFormError(err);
  }
  refresh();
  return { ok: true, at: Date.now() };
}
