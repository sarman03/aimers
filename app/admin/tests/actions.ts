"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { adminActor as actor } from "@/lib/admin/actor";
import type { AdminFormState } from "@/lib/admin/form-data";
import {
  addQuestionsForm, questionOpForm, randomPickForm, saveTestForm, sectionForm, testOpForm, type ActionResult,
} from "@/lib/exams/form-action";

const BASE = "/admin/tests";

function finish(r: ActionResult): AdminFormState {
  if ("redirectTo" in r) redirect(r.redirectTo);
  if (r.state.ok) refresh();
  return r.state;
}

export async function saveTestAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  return finish(await saveTestForm(await actor(), fd, BASE));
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
  return finish(await testOpForm(await actor(), fd, BASE));
}
