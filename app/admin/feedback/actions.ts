"use server";

import { refresh } from "next/cache";
import { adminActor } from "@/lib/admin/actor";
import { feedbackUpdateSchema, updateFeedback } from "@/lib/admin/content/feedback";
import { formValues, invalid, toFormError, type AdminFormState } from "@/lib/admin/form-data";

export async function saveFeedbackAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const parsed = feedbackUpdateSchema.safeParse(formValues(fd));
  if (!parsed.success) return invalid(parsed.error);
  try {
    await updateFeedback(String(fd.get("id")), parsed.data, actor);
  } catch (err) {
    return toFormError(err);
  }
  refresh();
  return { ok: true, at: Date.now(), message: "Saved." };
}
