import { z } from "zod";
import { AdminRuleError, ClashError, FieldError, NotFoundError } from "./errors";

export type AdminFormState = { ok?: boolean; at?: number; message?: string; error?: string; fieldErrors?: Record<string, string>; clashes?: string[] };

/** FormData → plain object. Fields in arrayFields always become string arrays (empty when absent); File values are kept. */
export function formValues(fd: FormData, arrayFields: string[] = []): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of new Set(fd.keys())) {
    out[key] = arrayFields.includes(key) ? fd.getAll(key).map(String) : fd.get(key);
  }
  for (const key of arrayFields) out[key] ??= [];
  return out;
}

const blank = (v: unknown) => v === undefined || v === null || (typeof v === "string" && v.trim() === "");

export const requiredText = (label: string, max: number) =>
  z.string({ error: `${label} is required` }).trim().min(1, `${label} is required`).max(max, `${label} must be at most ${max} characters`);

export const optionalText = (max: number) =>
  z.preprocess((v) => (blank(v) ? "" : v), z.string().trim().max(max, `Must be at most ${max} characters`));

export const optionalSlug = z.preprocess(
  (v) => (blank(v) ? "" : String(v).trim().toLowerCase()),
  z.union([z.literal(""), z.string().max(80, "At most 80 characters").regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and single hyphens")]),
);

export const checkbox = z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean());

export const intField = (label: string, min: number, max: number, fallback?: number) =>
  z.preprocess(
    (v) => (blank(v) ? fallback : Number(v)),
    z.number({ error: `${label} is required` }).int(`${label} must be a whole number`).min(min, `${label} must be at least ${min}`).max(max, `${label} must be at most ${max}`),
  );

export const optionalInt = (label: string, min: number, max: number) =>
  z.preprocess(
    (v) => (blank(v) ? null : Number(v)),
    z.number().int(`${label} must be a whole number`).min(min, `${label} must be at least ${min}`).max(max, `${label} must be at most ${max}`).nullable(),
  );

export const objectId = z.string().regex(/^[a-f0-9]{24}$/, "Choose an option");
export const objectIdList = z.array(objectId).default([]);

export const linesToList = (s: string): string[] => s.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

export function invalid(err: z.ZodError): AdminFormState {
  const fieldErrors = Object.fromEntries(
    Object.entries(z.flattenError(err).fieldErrors).map(([k, v]) => [k, (v as string[] | undefined)?.[0] ?? "Invalid value"]),
  );
  return { error: "Please correct the highlighted fields.", fieldErrors };
}

/** Known admin errors become form state; anything unexpected is rethrown so it is logged and shown by the error page. */
export function toFormError(err: unknown): AdminFormState {
  if (err instanceof FieldError) return { error: "Please correct the highlighted fields.", fieldErrors: { [err.field]: err.message } };
  if (err instanceof ClashError) return { error: err.message, clashes: err.clashes };
  if (err instanceof AdminRuleError || err instanceof NotFoundError) return { error: err.message };
  throw err;
}

const LINK_RE = /^(\/(?!\/)[^\s]*|https?:\/\/[^\s/$.?#][^\s]*)$/i;
const LINK_MSG = 'Use a page path such as "/courses" or a full https:// link';

/** An internal path ("/courses") or an http(s) URL. Anything else, including javascript: and protocol-relative URLs, is refused. */
export const linkField = (label: string, required: boolean) =>
  z.preprocess(
    (v) => (typeof v === "string" ? v.trim() : ""),
    required
      ? z.string().min(1, `${label} is required`).max(500).regex(LINK_RE, LINK_MSG)
      : z.union([z.literal(""), z.string().max(500).regex(LINK_RE, LINK_MSG)]),
  );

export const optionalUrl = z.preprocess(
  (v) => (typeof v === "string" ? v.trim() : ""),
  z.union([z.literal(""), z.string().max(300).regex(/^https:\/\/[^\s/$.?#][^\s]*$/i, "Use a full link starting with https://")]),
);

export const optionalEmail = z.preprocess(
  (v) => (typeof v === "string" ? v.trim().toLowerCase() : ""),
  z.union([z.literal(""), z.email("Enter a valid email address")]),
);

/** Reads rows named `${prefix}${i}_${field}` for i < max, trimming values and dropping rows isBlank() rejects. */
export function collectRows(
  fd: FormData,
  prefix: string,
  fields: string[],
  max: number,
  isBlank: (row: Record<string, string>) => boolean,
): Record<string, string>[] {
  const rows: Record<string, string>[] = [];
  for (let i = 0; i < max; i++) {
    const row = Object.fromEntries(fields.map((f) => [f, String(fd.get(`${prefix}${i}_${f}`) ?? "").trim()]));
    if (!isBlank(row)) rows.push(row);
  }
  return rows;
}

/** "# Title" starts a block; the following lines form its body (joined with spaces). */
export function parseBlocks(text: string): { blocks: { title: string; body: string }[]; error?: string } {
  const blocks: { title: string; lines: string[] }[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("#")) {
      const title = line.replace(/^#+\s*/, "");
      if (title) blocks.push({ title, lines: [] });
      continue;
    }
    if (blocks.length === 0) return { blocks: [], error: 'Start with a heading line such as "# Our philosophy", then write its text below it.' };
    blocks[blocks.length - 1].lines.push(line);
  }
  return { blocks: blocks.map((b) => ({ title: b.title, body: b.lines.join(" ") })) };
}

export function formatBlocks(blocks: { title: string; body: string }[]): string {
  return blocks.map((b) => `# ${b.title}\n${b.body}`).join("\n\n");
}
