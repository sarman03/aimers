"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { adminActor } from "@/lib/admin/actor";
import { createTestSeries, deleteTestSeries, getTestSeriesAdmin, testSeriesSchema, updateTestSeries } from "@/lib/admin/catalog/test-series";
import { formValues, invalid, toFormError, type AdminFormState } from "@/lib/admin/form-data";
import { CACHE_TAGS } from "@/lib/content/cache-tags";
import { deleteImageByUrl, ImageError, imageFromForm } from "@/lib/media/images";
import { scheduleForm } from "@/lib/exams/schedule-form";
import { commitUploadForm, previewUploadForm, type TestUploadState } from "@/lib/exams/upload-form";

export async function saveTestSeriesAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const parsed = testSeriesSchema.safeParse(formValues(fd, ["includedIn"]));
  if (!parsed.success) return invalid(parsed.error);
  const id = String(fd.get("id") ?? "");
  const current = id ? ((await getTestSeriesAdmin(id))?.thumbnail ?? null) : null;
  let image;
  try {
    image = await imageFromForm(fd, "thumbnail", current, { maxEdge: 1600, actorId: actor.id });
  } catch (err) {
    if (err instanceof ImageError) return { error: "Please correct the highlighted fields.", fieldErrors: { thumbnail: err.message } };
    throw err;
  }
  let newId = id;
  try {
    if (id) await updateTestSeries(id, parsed.data, actor, image.url);
    else newId = await createTestSeries(parsed.data, actor, image.url);
  } catch (err) {
    await deleteImageByUrl(image.uploaded);
    return toFormError(err);
  }
  await deleteImageByUrl(image.replaced);
  updateTag(CACHE_TAGS.catalog);
  if (!id) redirect(`/admin/test-series/${newId}?done=created`);
  refresh();
  return { ok: true, at: Date.now(), message: "Test series saved." };
}

export async function removeTestSeriesAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  try {
    await deleteTestSeries(String(fd.get("id")), actor);
  } catch (err) {
    return toFormError(err);
  }
  updateTag(CACHE_TAGS.catalog);
  redirect("/admin/test-series?done=deleted");
}

export async function scheduleAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const state = await scheduleForm(await adminActor(), fd);
  if (!state.ok) return state;
  updateTag(CACHE_TAGS.catalog);
  refresh();
  return state;
}

export async function previewTestUploadAction(_prev: TestUploadState, fd: FormData): Promise<TestUploadState> {
  return previewUploadForm(await adminActor(), fd);
}

/** Makes a draft, which the website doesn't list, so its cached pages stay as they are. */
export async function commitTestUploadAction(_prev: TestUploadState, fd: FormData): Promise<TestUploadState> {
  const r = await commitUploadForm(await adminActor(), fd);
  if ("redirectTo" in r) redirect(r.redirectTo);
  return r.state;
}
