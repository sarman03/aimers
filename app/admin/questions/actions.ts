"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { adminActor } from "@/lib/admin/actor";
import type { AdminFormState } from "@/lib/admin/form-data";
import {
  archiveQuestionForm, commitImportForm, deleteQuestionForm, previewImportForm, saveNewQuestionsForm, saveQuestionForm, type ActionResult, type ImportState,
} from "@/lib/questions/form-action";

const BASE = "/admin/questions";

function finish(r: ActionResult): AdminFormState {
  if ("redirectTo" in r) redirect(r.redirectTo);
  if (r.state.ok) refresh();
  return r.state;
}

export async function saveNewQuestionsAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  return finish(await saveNewQuestionsForm(await adminActor(), fd, BASE));
}

export async function saveQuestionAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  return finish(await saveQuestionForm(await adminActor(), fd, BASE));
}

export async function archiveQuestionAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  return finish(await archiveQuestionForm(await adminActor(), fd, BASE));
}

export async function deleteQuestionAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  return finish(await deleteQuestionForm(await adminActor(), fd, BASE));
}

export async function previewImportAction(_prev: ImportState, fd: FormData): Promise<ImportState> {
  return previewImportForm(await adminActor(), fd);
}

export async function commitImportAction(_prev: ImportState, fd: FormData): Promise<ImportState> {
  const r = await commitImportForm(await adminActor(), fd);
  if (r.done) refresh();
  return r;
}
