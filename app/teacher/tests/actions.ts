"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import type { Actor } from "@/lib/admin/actor";
import { requireRole } from "@/lib/auth/session";
import type { AdminFormState } from "@/lib/admin/form-data";
import { CACHE_TAGS } from "@/lib/content/cache-tags";
import {
  addQuestionsForm, questionOpForm, randomPickForm, saveTestForm, sectionForm, testOpForm, writeQuestionsForm, type ActionResult,
} from "@/lib/exams/form-action";
import { commitUploadForm, previewUploadForm, type TestUploadState } from "@/lib/exams/upload-form";

const BASE = "/teacher/tests";

async function actor(): Promise<Actor> {
  const user = await requireRole(["teacher"], BASE);
  return { id: user.id, role: user.role };
}

/** After a change to a test itself: the website lists the published tests of each series. */
function finishTest(r: ActionResult): AdminFormState {
  if ("redirectTo" in r || r.state.ok) updateTag(CACHE_TAGS.catalog);
  return finish(r);
}

function finish(r: ActionResult): AdminFormState {
  if ("redirectTo" in r) redirect(r.redirectTo);
  if (r.state.ok) refresh();
  return r.state;
}

export async function saveTestAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  return finishTest(await saveTestForm(await actor(), fd));
}

export async function sectionAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  return finish(await sectionForm(await actor(), fd));
}

export async function questionOpAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  return finish(await questionOpForm(await actor(), fd));
}

export async function addQuestionsAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  return finish(await addQuestionsForm(await actor(), fd));
}

export async function writeQuestionsAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  return finish(await writeQuestionsForm(await actor(), fd));
}

export async function randomPickAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  return finish(await randomPickForm(await actor(), fd));
}

export async function testOpAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  return finishTest(await testOpForm(await actor(), fd));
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
