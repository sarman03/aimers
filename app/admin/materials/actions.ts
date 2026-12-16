"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { adminActor } from "@/lib/admin/actor";
import type { AdminFormState } from "@/lib/admin/form-data";
import { deleteMaterialForm, saveMaterialForm } from "@/lib/materials/form-action";

export async function saveMaterialAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const r = await saveMaterialForm(await adminActor(), fd, "/admin/materials");
  if ("redirectTo" in r) redirect(r.redirectTo);
  if (r.state.ok) refresh();
  return r.state;
}

export async function deleteMaterialAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const r = await deleteMaterialForm(await adminActor(), fd, "/admin/materials");
  if ("redirectTo" in r) redirect(r.redirectTo);
  return r.state;
}
