import type { Actor } from "@/lib/admin/actor";
import { formValues, invalid, toFormError, type AdminFormState } from "@/lib/admin/form-data";
import { ImportError, MAX_IMPORT_BYTES, commitImport, previewImport, type ImportPreview } from "./import";
import { createQuestion, deleteQuestion, setQuestionArchived, updateQuestion } from "./questions";
import { questionFromForm, questionSchema } from "./schema";

export type ActionResult = { state: AdminFormState } | { redirectTo: string };

/** The bodies of the admin and teacher actions: they differ only in who acts and where the pages live. */
export async function saveQuestionForm(actor: Actor, fd: FormData, base: string): Promise<ActionResult> {
  const id = fd.get("id") ? String(fd.get("id")) : null;
  const parsed = questionSchema.safeParse(questionFromForm(formValues(fd, ["optionId", "optionText", "optionImage"])));
  if (!parsed.success) return { state: invalid(parsed.error) };
  try {
    if (!id) return { redirectTo: `${base}/${await createQuestion(parsed.data, actor)}?done=created` };
    const r = await updateQuestion(id, parsed.data, actor);
    return { state: { ok: true, at: Date.now(), message: r.changed ? `Saved as version ${r.version}.` : "No changes to save." } };
  } catch (err) {
    return { state: toFormError(err) };
  }
}

export async function archiveQuestionForm(actor: Actor, fd: FormData, base: string): Promise<ActionResult> {
  const id = String(fd.get("id"));
  const archive = fd.get("archive") === "1";
  try {
    await setQuestionArchived(id, archive, actor);
  } catch (err) {
    return { state: toFormError(err) };
  }
  return { redirectTo: `${base}/${id}?done=${archive ? "archived" : "restored"}` };
}

export async function deleteQuestionForm(actor: Actor, fd: FormData, base: string): Promise<ActionResult> {
  const id = String(fd.get("id"));
  try {
    const r = await deleteQuestion(id, actor);
    return { redirectTo: r === "deleted" ? `${base}?done=deleted` : `${base}/${id}?done=archived_used` };
  } catch (err) {
    return { state: toFormError(err) };
  }
}

export type ImportState = { error?: string; preview?: ImportPreview; done?: string; at?: number };

export async function previewImportForm(actor: Actor, fd: FormData): Promise<ImportState> {
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a .csv or .xlsx file." };
  if (file.size > MAX_IMPORT_BYTES) return { error: "Files must be 2 MB or smaller. Split large question sets into several files." };
  try {
    const preview = await previewImport(actor, file.name, new Uint8Array(await file.arrayBuffer()), fd.get("createMissing") === "on");
    return { preview, at: Date.now() };
  } catch (err) {
    if (err instanceof ImportError) return { error: err.message };
    throw err;
  }
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export async function commitImportForm(actor: Actor, fd: FormData): Promise<ImportState> {
  try {
    const r = await commitImport(actor, String(fd.get("batchId") ?? ""));
    const parts = [`Imported ${plural(r.imported, "question")}.`];
    if (r.skipped) parts.push(`${plural(r.skipped, "row")} with problems ${r.skipped === 1 ? "was" : "were"} skipped.`);
    if (r.chapters || r.topics) parts.push(`Created ${plural(r.chapters, "chapter")} and ${plural(r.topics, "topic")}.`);
    return { done: parts.join(" "), at: Date.now() };
  } catch (err) {
    if (err instanceof ImportError) return { error: err.message };
    throw err;
  }
}
