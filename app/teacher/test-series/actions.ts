"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import type { Actor } from "@/lib/admin/actor";
import type { AdminFormState } from "@/lib/admin/form-data";
import { requireRole } from "@/lib/auth/session";
import { CACHE_TAGS } from "@/lib/content/cache-tags";
import { scheduleForm } from "@/lib/exams/schedule-form";
import { commitUploadForm, previewUploadForm, type TestUploadState } from "@/lib/exams/upload-form";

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

export async function previewTestUploadAction(_prev: TestUploadState, fd: FormData): Promise<TestUploadState> {
  return previewUploadForm(await actor(), fd);
}

/** Makes a draft, which the website doesn't list, so its cached pages stay as they are. */
export async function commitTestUploadAction(_prev: TestUploadState, fd: FormData): Promise<TestUploadState> {
  const r = await commitUploadForm(await actor(), fd);
  if ("redirectTo" in r) redirect(r.redirectTo);
  return r.state;
}
