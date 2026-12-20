"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { getTeacherSettings, requestProfileChange, teacherProfileChangeSchema, withdrawProfileChange } from "@/lib/account/teacher-profile";
import { formValues, invalid, type AdminFormState } from "@/lib/admin/form-data";
import { requireRole } from "@/lib/auth/session";
import { deleteImageByUrl, ImageError, imageFromForm } from "@/lib/media/images";

export async function requestProfileChangeAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const user = await requireRole(["teacher"], "/teacher/settings");
  const parsed = teacherProfileChangeSchema.safeParse(formValues(fd));
  if (!parsed.success) return invalid(parsed.error);
  const settings = await getTeacherSettings(user.id);
  // The form shows changes still waiting, so an unchanged photo there keeps the waiting one.
  const pendingPhoto = settings.pending?.changes.find((c) => c.field === "photo");
  const current = pendingPhoto ? pendingPhoto.after : (settings.values.photo ?? null);
  let photo;
  try {
    photo = await imageFromForm(fd, "photo", current, { maxEdge: 800, actorId: user.id });
  } catch (err) {
    if (err instanceof ImageError) return { error: "Please correct the highlighted fields.", fieldErrors: { photo: err.message } };
    throw err;
  }
  let sent: boolean;
  try {
    sent = await requestProfileChange({ id: user.id, role: user.role }, parsed.data, photo);
  } catch (err) {
    await deleteImageByUrl(photo.uploaded);
    throw err;
  }
  if (!sent) return { error: "Nothing has changed yet. Edit a field, then send it." };
  refresh();
  return { ok: true, at: Date.now(), message: "Sent to the admin. Your profile changes once they approve it." };
}

export async function withdrawProfileChangeAction(): Promise<AdminFormState> {
  const user = await requireRole(["teacher"], "/teacher/settings");
  await withdrawProfileChange({ id: user.id, role: user.role });
  redirect("/teacher/settings?done=profile_withdrawn");
}
