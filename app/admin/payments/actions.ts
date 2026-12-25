"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { adminActor } from "@/lib/admin/actor";
import { formatINR } from "@/lib/format";
import { formValues, invalid, toFormError, type AdminFormState } from "@/lib/admin/form-data";
import { closePlan, instalmentSchema, recordInstalment, scheduleSchema, scheduleValues, updateSchedule, type ScheduleInput } from "@/lib/admin/payments/instalments";
import { offlinePaymentSchema, recordOfflinePayment } from "@/lib/admin/payments/payments";

export async function recordOfflinePaymentAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const parsed = offlinePaymentSchema.safeParse(formValues(fd, ["batchIds"]));
  // With "Paying in instalments" ticked, problems in either half are shown together.
  let schedule: ScheduleInput | undefined;
  if (fd.get("instalments") === "on") {
    const s = scheduleSchema.safeParse(scheduleValues(fd));
    if (!s.success) {
      const own = parsed.success ? {} : invalid(parsed.error).fieldErrors;
      return { ...invalid(s.error), fieldErrors: { ...own, ...invalid(s.error).fieldErrors } };
    }
    schedule = s.data;
  }
  if (!parsed.success) return invalid(parsed.error);
  let result: Awaited<ReturnType<typeof recordOfflinePayment>>;
  try {
    result = await recordOfflinePayment(parsed.data, actor, schedule);
  } catch (err) {
    return toFormError(err);
  }
  redirect(`/admin/students/${result.studentId}?done=${result.extended ? "extended" : "recorded"}`);
}

export async function recordInstalmentAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const parsed = instalmentSchema.safeParse(formValues(fd));
  if (!parsed.success) return invalid(parsed.error);
  let done: Awaited<ReturnType<typeof recordInstalment>>;
  try {
    done = await recordInstalment(parsed.data, actor);
  } catch (err) {
    return toFormError(err);
  }
  refresh();
  const left = `${formatINR(done.balance / 100)} still to pay.`;
  const message = done.balance === 0 ? "Instalment recorded. The fee is fully paid." : done.stage === "paused" ? `Instalment recorded. ${left} Access stays paused because an instalment is still late.` : `Instalment recorded. ${left}`;
  return { ok: true, at: Date.now(), message };
}

export async function changeScheduleAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const parsed = scheduleSchema.safeParse(scheduleValues(fd));
  if (!parsed.success) return invalid(parsed.error);
  try {
    await updateSchedule(String(fd.get("planId")), parsed.data, actor);
  } catch (err) {
    return toFormError(err);
  }
  refresh();
  return { ok: true, at: Date.now(), message: "Schedule saved. The student sees the new dates now." };
}

export async function closePlanAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  try {
    await closePlan(String(fd.get("planId")), actor);
  } catch (err) {
    return toFormError(err);
  }
  refresh();
  return { ok: true, at: Date.now(), message: "Plan closed. Nothing more is due." };
}
