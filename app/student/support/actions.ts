"use server";

import { formValues, invalid, toFormError, type AdminFormState } from "@/lib/admin/form-data";
import { requireRole } from "@/lib/auth/session";
import { FeedbackError, feedbackSchema, submitFeedback } from "@/lib/feedback/feedback";

export async function sendFeedbackAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const user = await requireRole(["student"], "/student/support");
  const parsed = feedbackSchema.safeParse(formValues(fd));
  if (!parsed.success) {
    const state = invalid(parsed.error);
    if (state.fieldErrors?.rating) state.fieldErrors.rating = "Choose a rating from 1 to 5 stars";
    return state;
  }
  try {
    await submitFeedback(user.id, parsed.data);
  } catch (err) {
    if (err instanceof FeedbackError) return { error: err.message };
    return toFormError(err);
  }
  return { ok: true, at: Date.now(), message: "Thank you! Your feedback has been sent to the Aimers team." };
}
