"use server";

import { refresh } from "next/cache";
import { getStudentProfile, saveStudentProfile, studentProfileSchema } from "@/lib/account/student-profile";
import { formValues, invalid, type AdminFormState } from "@/lib/admin/form-data";
import { todayInIndia } from "@/lib/auth/age";
import { requireRole } from "@/lib/auth/session";
import { listExamCategories } from "@/lib/content/catalog";
import { deleteImageByUrl, ImageError, imageFromForm } from "@/lib/media/images";

export async function saveStudentProfileAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const user = await requireRole(["student"], "/student/settings");
  const categories = await listExamCategories();
  const parsed = studentProfileSchema({ examSlugs: categories.map((c) => c.slug), today: todayInIndia() }).safeParse(formValues(fd));
  if (!parsed.success) return invalid(parsed.error);
  const current = (await getStudentProfile(user.id)).image;
  let image;
  try {
    image = await imageFromForm(fd, "photo", current, { maxEdge: 512, actorId: user.id });
  } catch (err) {
    if (err instanceof ImageError) return { error: "Please correct the highlighted fields.", fieldErrors: { photo: err.message } };
    throw err;
  }
  try {
    await saveStudentProfile({ id: user.id, role: user.role }, parsed.data, image.url);
  } catch (err) {
    await deleteImageByUrl(image.uploaded);
    throw err;
  }
  if (image.replaced) await deleteImageByUrl(image.replaced);
  refresh();
  return { ok: true, at: Date.now(), message: "Saved. Your details are up to date." };
}
