import type { Actor } from "@/lib/admin/actor";
import { AdminRuleError } from "@/lib/admin/errors";
import { formValues, invalid, toFormError, type AdminFormState } from "@/lib/admin/form-data";
import {
  addQuestions, assertCanAddQuestions, addRandomQuestions, addSection, createTest, deleteTest, duplicateTest, moveQuestion, publishTest, releaseAnswers,
  removeQuestion, removeSection, setTestClosed, swapQuestion, unpublishTest, updateSection, updateTestDetails,
} from "./builder";
import { makePlannedTest } from "@/lib/plan/plan";
import { readNewQuestions } from "@/lib/questions/form-action";
import { createQuestions, deleteQuestion } from "@/lib/questions/questions";
import { testsPath } from "./area";
import { PATTERNS, isPattern } from "./patterns";
import { randomPickSchema, sectionSchema, testDetailsSchema } from "./schema";

export type ActionResult = { state: AdminFormState } | { redirectTo: string };

const ok = (message: string): ActionResult => ({ state: { ok: true, at: Date.now(), message } });
const home = (actor: Actor) => testsPath(actor.role === "admin" ? "admin" : "teacher");
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Runs a service call, turning known admin errors into form state. */
async function run(fn: () => Promise<ActionResult>): Promise<ActionResult> {
  try {
    return await fn();
  } catch (err) {
    return { state: toFormError(err) };
  }
}

/* The bodies of the admin and teacher actions: they differ only in who acts and where the pages live. */

export async function saveTestForm(actor: Actor, fd: FormData): Promise<ActionResult> {
  const id = fd.get("id") ? String(fd.get("id")) : null;
  const parsed = testDetailsSchema.safeParse(formValues(fd, ["batches"]));
  if (!parsed.success) return { state: invalid(parsed.error) };
  const pattern = fd.get("pattern");
  const sections = isPattern(pattern) ? PATTERNS[pattern].sections.map(({ questions, ...s }) => ({ ...s, targetQuestions: questions, questionIds: [] })) : undefined;
  return run(async () => {
    if (!id) {
      const make = () => createTest(parsed.data, actor, sections);
      const plan = fd.get("plan");
      return { redirectTo: `${home(actor)}/${plan ? await makePlannedTest(actor, String(plan), make) : await make()}?done=created` };
    }
    await updateTestDetails(id, parsed.data, actor);
    return ok("Details saved.");
  });
}

export async function sectionForm(actor: Actor, fd: FormData): Promise<ActionResult> {
  const id = String(fd.get("id"));
  const key = String(fd.get("sectionKey") ?? "");
  const op = String(fd.get("op"));
  if (op === "remove") return run(async () => (await removeSection(id, key, actor), ok("Section removed.")));
  const parsed = sectionSchema.safeParse(formValues(fd));
  if (!parsed.success) return { state: invalid(parsed.error) };
  return run(async () => {
    if (op === "add") {
      await addSection(id, parsed.data, actor);
      return ok("Section added.");
    }
    await updateSection(id, key, parsed.data, actor);
    return ok("Section saved.");
  });
}

export async function questionOpForm(actor: Actor, fd: FormData): Promise<ActionResult> {
  const id = String(fd.get("id"));
  const section = String(fd.get("sectionKey"));
  const key = String(fd.get("key"));
  const op = String(fd.get("op"));
  return run(async () => {
    if (op === "remove") return (await removeQuestion(id, section, key, actor), ok("Removed."));
    if (op === "up" || op === "down") return (await moveQuestion(id, section, key, op, actor), ok("Moved."));
    if (op === "swap") {
      return (await swapQuestion(id, section, key, actor))
        ? ok("Swapped for another question.")
        : { state: { error: "No other unused question with the same subject, chapter and difficulty." } };
    }
    return { state: { error: "Unknown action." } };
  });
}

export async function addQuestionsForm(actor: Actor, fd: FormData): Promise<ActionResult> {
  const id = String(fd.get("id"));
  const section = String(fd.get("sectionKey") ?? "");
  const ids = fd.getAll("questionId").map(String);
  if (ids.length === 0) return { state: { error: "Tick the questions to add." } };
  return run(async () => {
    const r = await addQuestions(id, section, ids, actor);
    const parts = [`Added ${plural(r.added, "question")}.`];
    if (r.skipped) parts.push(`${plural(r.skipped, "question")} ${r.skipped === 1 ? "was" : "were"} already in the test or can't be used.`);
    return ok(parts.join(" "));
  });
}

/** Questions typed on the test itself: saved to the question bank and put in the section, or neither. */
export async function writeQuestionsForm(actor: Actor, fd: FormData): Promise<ActionResult> {
  const id = String(fd.get("id"));
  const section = String(fd.get("sectionKey") ?? "");
  const read = readNewQuestions(fd);
  if ("state" in read) return read;
  return run(async () => {
    await assertCanAddQuestions(id, section, read.inputs.length, actor);
    const ids = await createQuestions(read.inputs, actor);
    try {
      const r = await addQuestions(id, section, ids, actor);
      if (r.added !== ids.length) throw new AdminRuleError("The questions couldn't be added to this test. Reload the page and try again.");
    } catch (err) {
      for (const q of ids) await deleteQuestion(q, actor);
      throw err;
    }
    return { redirectTo: `${home(actor)}/${id}?done=questions_written&n=${ids.length}` };
  });
}

export async function randomPickForm(actor: Actor, fd: FormData): Promise<ActionResult> {
  const id = String(fd.get("id"));
  const section = String(fd.get("sectionKey"));
  const parsed = randomPickSchema.safeParse(formValues(fd));
  if (!parsed.success) return { state: invalid(parsed.error) };
  return run(async () => {
    const r = await addRandomQuestions(id, section, parsed.data, actor);
    if (r.added === 0) return { state: { error: "No unused questions match. Try a wider choice." } };
    if (r.added < parsed.data.count) return ok(`Only ${plural(r.available, "unused question")} matched, so ${r.added === 1 ? "it was" : "all were"} added.`);
    return ok(`Added ${plural(r.added, "question")} at random.`);
  });
}

const OP_MESSAGES: Record<string, string> = {
  publish: "published", unpublish: "unpublished", close: "closed", reopen: "reopened", release: "answers_released",
};

export async function testOpForm(actor: Actor, fd: FormData): Promise<ActionResult> {
  const id = String(fd.get("id"));
  const op = String(fd.get("op"));
  return run(async () => {
    switch (op) {
      case "publish": await publishTest(id, actor); break;
      case "unpublish": await unpublishTest(id, actor); break;
      case "close": await setTestClosed(id, true, actor); break;
      case "reopen": await setTestClosed(id, false, actor); break;
      case "release": await releaseAnswers(id, actor); break;
      case "duplicate": return { redirectTo: `${home(actor)}/${await duplicateTest(id, actor)}?done=duplicated` };
      case "delete": await deleteTest(id, actor); return { redirectTo: `${home(actor)}?done=deleted` };
      default: return { state: { error: "Unknown action." } };
    }
    return { redirectTo: `${home(actor)}/${id}?done=${OP_MESSAGES[op]}` };
  });
}
