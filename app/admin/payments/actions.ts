"use server";

import { redirect } from "next/navigation";
import { adminActor } from "@/lib/admin/actor";
import { formValues, invalid, toFormError, type AdminFormState } from "@/lib/admin/form-data";
import { offlinePaymentSchema, recordOfflinePayment } from "@/lib/admin/payments/payments";

export async function recordOfflinePaymentAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const parsed = offlinePaymentSchema.safeParse(formValues(fd, ["batchIds"]));
  if (!parsed.success) return invalid(parsed.error);
  let result: Awaited<ReturnType<typeof recordOfflinePayment>>;
  try {
    result = await recordOfflinePayment(parsed.data, actor);
  } catch (err) {
    return toFormError(err);
  }
  redirect(`/admin/students/${result.studentId}?done=${result.extended ? "extended" : "recorded"}`);
}
