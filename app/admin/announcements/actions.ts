"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { adminActor } from "@/lib/admin/actor";
import { announcementSchema, createAnnouncement, deleteAnnouncement, updateAnnouncement } from "@/lib/admin/content/announcements";
import { formValues, invalid, toFormError, type AdminFormState } from "@/lib/admin/form-data";
import { CACHE_TAGS } from "@/lib/content/cache-tags";

export async function saveAnnouncement(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const parsed = announcementSchema.safeParse(formValues(fd, ["batches"]));
  if (!parsed.success) return invalid(parsed.error);
  const id = String(fd.get("id") ?? "");
  try {
    if (id) await updateAnnouncement(id, parsed.data, actor);
    else await createAnnouncement(parsed.data, actor);
  } catch (err) {
    return toFormError(err);
  }
  updateTag(CACHE_TAGS.announcements);
  redirect(`/admin/announcements?done=${id ? "saved" : "created"}`);
}

export async function removeAnnouncement(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  try {
    await deleteAnnouncement(String(fd.get("id")), actor);
  } catch (err) {
    return toFormError(err);
  }
  updateTag(CACHE_TAGS.announcements);
  redirect("/admin/announcements?done=deleted");
}
