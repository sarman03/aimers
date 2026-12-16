"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import type { Actor } from "@/lib/admin/actor";
import type { AdminFormState } from "@/lib/admin/form-data";
import { requireRole } from "@/lib/auth/session";
import { deleteMaterialForm, saveMaterialForm } from "@/lib/materials/form-action";

async function teacherActor(): Promise<Actor> {
  const user = await requireRole(["teacher"], "/teacher/materials");
  return { id: user.id, role: user.role };
}

export async function saveTeacherMaterialAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const r = await saveMaterialForm(await teacherActor(), fd, "/teacher/materials");
  if ("redirectTo" in r) redirect(r.redirectTo);
  if (r.state.ok) refresh();
  return r.state;
}

export async function deleteTeacherMaterialAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const r = await deleteMaterialForm(await teacherActor(), fd, "/teacher/materials");
  if ("redirectTo" in r) redirect(r.redirectTo);
  return r.state;
}
