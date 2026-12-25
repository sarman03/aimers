"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { adminActor } from "@/lib/admin/actor";
import { batchSchema, createBatch, deleteBatch, updateBatch } from "@/lib/admin/catalog/batches";
import { courseSchema, createCourse, deleteCourse, getCourseAdmin, updateCourse } from "@/lib/admin/catalog/courses";
import { syllabusTexts } from "@/lib/admin/catalog/syllabus";
import { formValues, invalid, toFormError, type AdminFormState } from "@/lib/admin/form-data";
import { CACHE_TAGS } from "@/lib/content/cache-tags";
import { deleteImageByUrl, ImageError, imageFromForm } from "@/lib/media/images";

export async function saveCourse(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const parsed = courseSchema.safeParse({ ...formValues(fd, ["subjects", "faculty"]), syllabus: syllabusTexts(fd) });
  if (!parsed.success) return invalid(parsed.error);
  const id = String(fd.get("id") ?? "");
  const current = id ? ((await getCourseAdmin(id))?.thumbnail ?? null) : null;

  let image;
  try {
    image = await imageFromForm(fd, "thumbnail", current, { maxEdge: 1600, actorId: actor.id });
  } catch (err) {
    if (err instanceof ImageError) return { error: "Please correct the highlighted fields.", fieldErrors: { thumbnail: err.message } };
    throw err;
  }

  let newId = id;
  try {
    if (id) await updateCourse(id, parsed.data, image.url, actor);
    else newId = await createCourse(parsed.data, image.url, actor);
  } catch (err) {
    await deleteImageByUrl(image.uploaded);
    return toFormError(err);
  }
  await deleteImageByUrl(image.replaced);
  updateTag(CACHE_TAGS.catalog);
  if (id) {
    refresh();
    return { ok: true, at: Date.now(), message: "Saved. The website now shows these changes." };
  }
  redirect(`/admin/courses/${newId}?done=created`);
}

export async function removeCourse(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  try {
    await deleteCourse(String(fd.get("id")), actor);
  } catch (err) {
    return toFormError(err);
  }
  updateTag(CACHE_TAGS.catalog);
  redirect("/admin/courses?done=deleted");
}

export async function saveBatch(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const parsed = batchSchema.safeParse(formValues(fd));
  if (!parsed.success) return invalid(parsed.error);
  const id = String(fd.get("id") ?? "");
  let moved = 0;
  try {
    if (id) ({ moved } = await updateBatch(id, parsed.data, actor));
    else await createBatch(String(fd.get("courseId")), parsed.data, actor);
  } catch (err) {
    return toFormError(err);
  }
  updateTag(CACHE_TAGS.catalog); // course pages list open batches
  refresh();
  return { ok: true, at: Date.now(), message: !id ? "Batch added." : moved > 0 ? `Batch saved. Access now ends on the new exam date for ${moved} student${moved === 1 ? "" : "s"}.` : "Batch saved." };
}

export async function removeBatch(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  try {
    await deleteBatch(String(fd.get("id")), actor);
  } catch (err) {
    return toFormError(err);
  }
  updateTag(CACHE_TAGS.catalog);
  refresh();
  return { ok: true, at: Date.now() };
}
