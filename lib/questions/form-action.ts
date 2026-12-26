import type { Actor } from "@/lib/admin/actor";
import { formValues, invalid, toFormError, type AdminFormState } from "@/lib/admin/form-data";
import { ImportError, MAX_IMPORT_BYTES, commitImport, previewImport, type ImportPreview } from "./import";
import { MAX_QUESTIONS_AT_ONCE } from "./labels";
import { createQuestion, createQuestions, deleteQuestion, setQuestionArchived, updateQuestion } from "./questions";
import { questionFromForm, questionSchema, type QuestionInput } from "./schema";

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

/** Fields chosen once for every question on the New question page. */
const SHARED_FIELDS = ["subjectId", "examCategoryId", "chapterId", "topicId", "difficulty", "defaultMarks", "defaultNegative"];
const QUESTION_FIELDS = ["text", "image", "optionId", "optionText", "optionImage", "correctOptionId", "explanation"];
const SHARED_ERRORS = new Set(SHARED_FIELDS);

/**
 * Reads one or more new questions: each card's fields ending in "_<key>" ("text_2"), and the shared
 * fields once. All are checked before any is saved.
 */
export function readNewQuestions(fd: FormData): { state: AdminFormState } | { inputs: QuestionInput[] } {
  const keys = [...new Set(fd.getAll("q").map(String))].filter((k) => /^[a-z0-9]{1,12}$/i.test(k));
  if (keys.length === 0) return { state: { error: "Add at least one question." } };
  if (keys.length > MAX_QUESTIONS_AT_ONCE) return { state: { error: `Save at most ${MAX_QUESTIONS_AT_ONCE} questions at a time.` } };

  const inputs: QuestionInput[] = [];
  const fieldErrors: Record<string, string> = {};
  const bad: number[] = [];
  keys.forEach((k, i) => {
    const one = new FormData();
    for (const name of SHARED_FIELDS) for (const v of fd.getAll(name)) one.append(name, v);
    for (const name of QUESTION_FIELDS) for (const v of fd.getAll(`${name}_${k}`)) one.append(name, v);
    const parsed = questionSchema.safeParse(questionFromForm(formValues(one, ["optionId", "optionText", "optionImage"])));
    if (parsed.success) return void inputs.push(parsed.data);
    const errors = invalid(parsed.error).fieldErrors ?? {};
    let own = false;
    for (const [field, message] of Object.entries(errors)) {
      if (SHARED_ERRORS.has(field)) fieldErrors[field] ??= message;
      else { fieldErrors[`${field}_${k}`] = message; own = true; }
    }
    if (own) bad.push(i + 1);
  });
  if (Object.keys(fieldErrors).length > 0) {
    const which = bad.length === 0 ? "" : bad.length === 1 ? ` Question ${bad[0]} needs fixing.` : ` Questions ${bad.join(", ")} need fixing.`;
    return { state: { error: `Nothing was saved yet. Please correct the highlighted fields.${which}`, fieldErrors } };
  }
  return { inputs };
}

export async function saveNewQuestionsForm(actor: Actor, fd: FormData, base: string): Promise<ActionResult> {
  const read = readNewQuestions(fd);
  if ("state" in read) return read;
  try {
    const ids = await createQuestions(read.inputs, actor);
    return { redirectTo: ids.length === 1 ? `${base}/${ids[0]}?done=questions_created&n=1` : `${base}?done=questions_created&n=${ids.length}` };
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
    const parts = [`Added ${plural(r.imported, "question")}.`];
    if (r.skipped) parts.push(`${plural(r.skipped, "row")} with problems ${r.skipped === 1 ? "was" : "were"} skipped.`);
    if (r.chapters || r.topics) parts.push(`Created ${plural(r.chapters, "chapter")} and ${plural(r.topics, "topic")}.`);
    return { done: parts.join(" "), at: Date.now() };
  } catch (err) {
    if (err instanceof ImportError) return { error: err.message };
    throw err;
  }
}
