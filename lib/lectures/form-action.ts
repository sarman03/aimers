import type { Actor } from "@/lib/admin/actor";
import { formValues, invalid, toFormError, type AdminFormState } from "@/lib/admin/form-data";
import { createLecture, deleteLecture, lectureSchema, updateLecture } from "./lectures";

export type LectureActionResult = { state: AdminFormState } | { redirectTo: string };

/** The body of the admin and teacher save actions: they differ only in who the actor is and where pages live. */
export async function saveLectureForm(actor: Actor, fd: FormData, base: string): Promise<LectureActionResult> {
  const id = fd.get("id") ? String(fd.get("id")) : null;
  const parsed = lectureSchema.safeParse(formValues(fd, ["batches"]));
  if (!parsed.success) return { state: invalid(parsed.error) };
  try {
    if (!id) {
      await createLecture(parsed.data, actor);
      return { redirectTo: `${base}?done=lecture_saved` };
    }
    await updateLecture(id, parsed.data, actor);
  } catch (err) {
    return { state: toFormError(err) };
  }
  return { state: { ok: true, at: Date.now(), message: parsed.data.videoKey ? "Saved. The new video replaced the old one." : "Saved." } };
}

export async function deleteLectureForm(actor: Actor, fd: FormData, base: string): Promise<LectureActionResult> {
  try {
    await deleteLecture(String(fd.get("id")), actor);
  } catch (err) {
    return { state: toFormError(err) };
  }
  return { redirectTo: `${base}?done=deleted` };
}
