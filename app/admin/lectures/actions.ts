"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { adminActor } from "@/lib/admin/actor";
import type { AdminFormState } from "@/lib/admin/form-data";
import { deleteLectureForm, saveLectureForm } from "@/lib/lectures/form-action";

export async function saveLectureAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const r = await saveLectureForm(await adminActor(), fd, "/admin/lectures");
  if ("redirectTo" in r) redirect(r.redirectTo);
  if (r.state.ok) refresh();
  return r.state;
}

export async function deleteLectureAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const r = await deleteLectureForm(await adminActor(), fd, "/admin/lectures");
  if ("redirectTo" in r) redirect(r.redirectTo);
  return r.state;
}
