"use server";

import { refresh } from "next/cache";
import { adminActor } from "@/lib/admin/actor";
import { formValues, invalid, toFormError, type AdminFormState } from "@/lib/admin/form-data";
import { enrolmentUpdateSchema, grantAccess, grantAccessSchema, setStudentStatus, signOutStudent, updateEnrolment } from "@/lib/admin/students/students";

const DONE: Record<string, string> = {
  extend: "End date updated.",
  suspend: "Enrolment suspended. The student has lost access.",
  reactivate: "Enrolment reactivated.",
  move: "Moved to the new batch.",
  refund: "Marked as refunded. Access removed. Remember to send the money back in your payment app or bank.",
};

export async function updateEnrolmentAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const parsed = enrolmentUpdateSchema.safeParse(formValues(fd));
  if (!parsed.success) return invalid(parsed.error);
  try {
    await updateEnrolment(String(fd.get("id")), parsed.data, actor);
  } catch (err) {
    return toFormError(err);
  }
  refresh();
  return { ok: true, at: Date.now(), message: DONE[parsed.data.op] };
}

export async function grantEnrolmentAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const parsed = grantAccessSchema.safeParse(formValues(fd, ["batchIds"]));
  if (!parsed.success) return invalid(parsed.error);
  let done: Awaited<ReturnType<typeof grantAccess>>;
  try {
    done = await grantAccess(parsed.data, actor);
  } catch (err) {
    return toFormError(err);
  }
  refresh();
  return { ok: true, at: Date.now(), message: done.skipped > 0 ? "Access granted. Anything they already had until the exam or longer was left unchanged." : "Access granted." };
}

export async function setStudentStatusAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const status = fd.get("status") === "suspended" ? "suspended" : "active";
  try {
    await setStudentStatus(String(fd.get("id")), status, actor);
  } catch (err) {
    return toFormError(err);
  }
  refresh();
  return { ok: true, at: Date.now(), message: status === "suspended" ? "Account suspended and signed out." : "Account reactivated." };
}

export async function signOutStudentAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  try {
    await signOutStudent(String(fd.get("id")), actor);
  } catch (err) {
    return toFormError(err);
  }
  refresh();
  return { ok: true, at: Date.now(), message: "Logged out. The student can now log in on another device." };
}
