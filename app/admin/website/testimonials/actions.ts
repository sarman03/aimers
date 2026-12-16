"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { adminActor } from "@/lib/admin/actor";
import { createTestimonial, deleteTestimonial, getTestimonialAdmin, testimonialSchema, updateTestimonial } from "@/lib/admin/content/testimonials";
import { formValues, invalid, toFormError, type AdminFormState } from "@/lib/admin/form-data";
import { CACHE_TAGS } from "@/lib/content/cache-tags";
import { deleteImageByUrl, ImageError, imageFromForm } from "@/lib/media/images";

export async function saveTestimonial(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const parsed = testimonialSchema.safeParse(formValues(fd));
  if (!parsed.success) return invalid(parsed.error);
  const id = String(fd.get("id") ?? "");
  const current = id ? ((await getTestimonialAdmin(id))?.photo ?? null) : null;
  let image;
  try {
    image = await imageFromForm(fd, "photo", current, { maxEdge: 400, actorId: actor.id });
  } catch (err) {
    if (err instanceof ImageError) return { error: "Please correct the highlighted fields.", fieldErrors: { photo: err.message } };
    throw err;
  }
  try {
    if (id) await updateTestimonial(id, parsed.data, image.url, actor);
    else await createTestimonial(parsed.data, image.url, actor);
  } catch (err) {
    await deleteImageByUrl(image.uploaded);
    return toFormError(err);
  }
  await deleteImageByUrl(image.replaced);
  updateTag(CACHE_TAGS.people);
  redirect(`/admin/website/testimonials?done=${id ? "saved" : "created"}`);
}

export async function removeTestimonial(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  try {
    await deleteTestimonial(String(fd.get("id")), actor);
  } catch (err) {
    return toFormError(err);
  }
  updateTag(CACHE_TAGS.people);
  redirect("/admin/website/testimonials?done=deleted");
}
