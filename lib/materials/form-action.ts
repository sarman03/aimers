import type { Actor } from "@/lib/admin/actor";
import { formValues, invalid, toFormError, type AdminFormState } from "@/lib/admin/form-data";
import { createMaterial, deleteMaterial, materialSchema, updateMaterial } from "./materials";

export type MaterialActionResult = { state: AdminFormState } | { redirectTo: string };

/** The body of the admin and teacher save actions: they differ only in who the actor is and where pages live. */
export async function saveMaterialForm(actor: Actor, fd: FormData, base: string): Promise<MaterialActionResult> {
  const id = fd.get("id") ? String(fd.get("id")) : null;
  const parsed = materialSchema.safeParse(formValues(fd, ["batches"]));
  if (!parsed.success) return { state: invalid(parsed.error) };
  try {
    if (!id) {
      await createMaterial(parsed.data, actor);
      return { redirectTo: `${base}?done=uploaded` };
    }
    await updateMaterial(id, parsed.data, actor);
  } catch (err) {
    return { state: toFormError(err) };
  }
  return { state: { ok: true, at: Date.now(), message: parsed.data.fileKey ? "Saved. The new file replaced the old one." : "Saved." } };
}

export async function deleteMaterialForm(actor: Actor, fd: FormData, base: string): Promise<MaterialActionResult> {
  try {
    await deleteMaterial(String(fd.get("id")), actor);
  } catch (err) {
    return { state: toFormError(err) };
  }
  return { redirectTo: `${base}?done=deleted` };
}
