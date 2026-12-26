"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import type { Actor } from "@/lib/admin/actor";
import type { AdminFormState } from "@/lib/admin/form-data";
import { requireRole } from "@/lib/auth/session";
import { CACHE_TAGS } from "@/lib/content/cache-tags";
import { commitPlanForm, deletePlanForm, previewPlanForm, savePlanForm, type PlanUploadState } from "@/lib/plan/form-action";

async function actor(): Promise<Actor> {
  const user = await requireRole(["teacher"], "/teacher/study-plan");
  return { id: user.id, role: user.role };
}

/** The website's course pages show the plan. */
function finish<S>(r: { state: S } | { redirectTo: string }): S {
  if ("state" in r) return r.state;
  updateTag(CACHE_TAGS.schedule);
  redirect(r.redirectTo);
}

export async function savePlanAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  return finish(await savePlanForm(await actor(), fd));
}

export async function deletePlanAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  return finish(await deletePlanForm(await actor(), fd));
}

export async function previewPlanAction(_prev: PlanUploadState, fd: FormData): Promise<PlanUploadState> {
  return previewPlanForm(await actor(), fd);
}

export async function commitPlanAction(_prev: PlanUploadState, fd: FormData): Promise<PlanUploadState> {
  return finish(await commitPlanForm(await actor(), fd));
}
