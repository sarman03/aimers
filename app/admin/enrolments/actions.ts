"use server";

import { refresh } from "next/cache";
import { adminActor } from "@/lib/admin/actor";
import { toFormError, type AdminFormState } from "@/lib/admin/form-data";
import { setRequestStatus } from "@/lib/enrolments/requests";

export async function setRequestStatusAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  try {
    await setRequestStatus(String(fd.get("id")), fd.get("status") === "new" ? "new" : "dismissed", actor);
  } catch (err) {
    return toFormError(err);
  }
  refresh();
  return { ok: true, at: Date.now() };
}
