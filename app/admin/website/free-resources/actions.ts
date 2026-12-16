"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { adminActor } from "@/lib/admin/actor";
import { createFreeResource, deleteFreeResource, freeResourceSchema, updateFreeResource } from "@/lib/admin/content/free-resources";
import { formValues, invalid, toFormError, type AdminFormState } from "@/lib/admin/form-data";
import { CACHE_TAGS } from "@/lib/content/cache-tags";

export async function saveFreeResource(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const parsed = freeResourceSchema.safeParse(formValues(fd));
  if (!parsed.success) return invalid(parsed.error);
  const id = String(fd.get("id") ?? "");
  try {
    if (id) await updateFreeResource(id, parsed.data, actor);
    else await createFreeResource(parsed.data, actor);
  } catch (err) {
    return toFormError(err);
  }
  updateTag(CACHE_TAGS.resources);
  redirect(`/admin/website/free-resources?done=${id ? "saved" : "created"}`);
}

export async function removeFreeResource(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  try {
    await deleteFreeResource(String(fd.get("id")), actor);
  } catch (err) {
    return toFormError(err);
  }
  updateTag(CACHE_TAGS.resources);
  redirect("/admin/website/free-resources?done=deleted");
}
