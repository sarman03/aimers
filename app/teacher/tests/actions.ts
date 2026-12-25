"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import type { Actor } from "@/lib/admin/actor";
import { requireRole } from "@/lib/auth/session";
import type { AdminFormState } from "@/lib/admin/form-data";
import { CACHE_TAGS } from "@/lib/content/cache-tags";
import {
  addQuestionsForm, questionOpForm, randomPickForm, saveTestForm, sectionForm, testOpForm, type ActionResult,
} from "@/lib/exams/form-action";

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

export async function randomPickAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  return finish(await randomPickForm(await actor(), fd));
}

export async function testOpAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  return finishTest(await testOpForm(await actor(), fd));
}
