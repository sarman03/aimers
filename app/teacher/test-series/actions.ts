"use server";

import { refresh, updateTag } from "next/cache";
import type { Actor } from "@/lib/admin/actor";
import type { AdminFormState } from "@/lib/admin/form-data";
import { requireRole } from "@/lib/auth/session";
import { CACHE_TAGS } from "@/lib/content/cache-tags";
import { scheduleForm } from "@/lib/exams/schedule-form";

async function actor(): Promise<Actor> {
  const user = await requireRole(["teacher"], "/teacher/test-series");
  return { id: user.id, role: user.role };
}

export async function scheduleAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const state = await scheduleForm(await actor(), fd);
  if (!state.ok) return state;
  updateTag(CACHE_TAGS.catalog);
  refresh();
  return state;
}
