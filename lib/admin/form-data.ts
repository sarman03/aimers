import { z } from "zod";
import { AdminRuleError, FieldError, NotFoundError } from "./errors";

export type AdminFormState = { ok?: boolean; at?: number; message?: string; error?: string; fieldErrors?: Record<string, string> };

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
  if (err instanceof AdminRuleError || err instanceof NotFoundError) return { error: err.message };
  throw err;
}
