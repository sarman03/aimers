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
  const current = id ? await getTestimonialAdmin(id) : null;
  const uploaded: (string | null)[] = [];
  const replaced: (string | null)[] = [];
  const images = { photo: null as string | null, screenshot: null as string | null };
  try {
    for (const name of ["photo", "screenshot"] as const) {
      try {
        // Private: a message waiting for the student's consent must not have a guessable address.
        const image = await imageFromForm(fd, name, current?.[name] ?? null, { maxEdge: name === "photo" ? 400 : 1200, actorId: actor.id, private: true });
        images[name] = image.url;
        uploaded.push(image.uploaded);
        replaced.push(image.replaced);
      } catch (err) {
        if (!(err instanceof ImageError)) throw err;
        await Promise.all(uploaded.map(deleteImageByUrl));
        return { error: "Please correct the highlighted fields.", fieldErrors: { [name]: err.message } };
      }
    }
    if (id) await updateTestimonial(id, parsed.data, images, actor);
    else await createTestimonial(parsed.data, images, actor);
  } catch (err) {
    await Promise.all(uploaded.map(deleteImageByUrl));
    return toFormError(err);
  }
  await Promise.all(replaced.map(deleteImageByUrl));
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
