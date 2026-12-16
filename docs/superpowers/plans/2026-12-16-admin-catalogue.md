# Admin Catalogue (Step 3a) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The admin can manage exam categories, subjects, chapters, topics, faculty, courses and batches from `/admin`, including uploading faculty photos and course thumbnails. Every change shows on the public site straight away.

**Architecture:**
- **Services.** Each entity has a service module in `lib/admin/catalog/`. It holds a Zod schema plus plain async functions that do the database work and write the audit log. Services know nothing about Next.js, so Vitest can test them against an in-memory MongoDB.
- **Actions.** Thin `"use server"` actions next to each admin route. They check the admin role, parse the `FormData`, call the service, refresh the public cache tag with `updateTag`, then redirect or refresh.
- **Images.** Images are resized to WebP with `sharp` and stored in a small MongoDB collection (`mediaimages`). A route handler serves them at `/media/<id>`. Step 6 can move them to R2 later without changing any page, because pages only ever see a URL string.

**Tech Stack:** Next.js 16.5 (App Router, Cache Components, server actions, `updateTag`/`refresh`), Mongoose 9, Zod 4, sharp 0.35, React 19 `useActionState`, Tailwind 4, Vitest 5 + mongodb-memory-server, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-16-aimers-platform-design.md`, mainly §5.2 (academic structure), §5.6 (faculty), §6.14 (admin dashboard), §4 (roles), §8 (security) and §11 step 3. The user chose on 2026-12-16 to (a) upload images now, using a small store, and (b) deliver step 3 in two halves. This plan is half **3a**. Half **3b** (site content sections, testimonials, free resources, FAQs, announcements, enquiries) gets its own plan after the user has reviewed 3a.

## Global Constraints

- Every admin page calls `requireRole(["admin"], <path>)`, and every admin server action calls `adminActor()`. Hiding things in the interface is never relied on for security (spec §4).
- Every create, update and delete writes an audit entry through `writeAudit` (spec §5.6 `auditLogs`: "Written for every admin or teacher change").
- Prices are whole rupees in INR (the existing `Course.price`/`mrp` convention). `validityDays` defaults to 365.
- Next.js 16 rules for this repo:
  - Admin pages and layouts read the session, so they export `instant = false`.
  - Reads of the session or request data sit inside `<Suspense>`.
  - Server actions refresh public data with `updateTag(CACHE_TAGS.x)` and refresh admin pages with `refresh()`. Both come from `next/cache`.
- Accessibility rules carried over from step 1:
  - Text contrast of at least 4.5:1 (`gold-700` for gold text on white, `slate-500` or darker for muted text).
  - Touch targets of at least 44px (`min-h-11`).
  - Every input has a `<label htmlFor>`; errors use `aria-invalid` and `aria-describedby`.
- Uploads accept JPG, PNG or WebP up to **4 MB**. The server-action body limit is `5mb`, below Netlify's 6 MB function request limit. Images are re-encoded to WebP, with EXIF data stripped and the longest edge capped (faculty 800 px, course thumbnails 1600 px).
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Never commit `.env.local`.

## File structure

```
lib/slug.ts                              slugify()
lib/admin/form-data.ts                   AdminFormState, formValues(), Zod field helpers, invalid(), toFormError()
lib/admin/errors.ts                      AdminRuleError, FieldError, rethrowDuplicate()
lib/admin/actor.ts                       Actor type, adminActor() for server actions
lib/admin/dates.ts                       IST date helpers for <input type="date">
lib/admin/catalog/exam-categories.ts     schema + service
lib/admin/catalog/subjects.ts            schema + service (subjects)
lib/admin/catalog/chapters.ts            schema + service (chapters and topics)
lib/admin/catalog/faculty.ts             schema + service
lib/admin/catalog/syllabus.ts            parseSyllabus()/formatSyllabus()
lib/admin/catalog/courses.ts             schema + service
lib/admin/catalog/batches.ts             schema + service
lib/media/images.ts                      processImage, saveImage, readImage, deleteImageByUrl, imageFromForm
lib/db/models/{chapter,topic,media-image}.ts   new models; batch.ts gains capacity
app/media/[id]/route.ts                  serves stored images
app/admin/layout.tsx                     passes <AdminNav/> to the shell
app/admin/{exam-categories,subjects,faculty,courses}/...   pages + actions.ts
components/admin/*                       form kit, nav, table, image field, delete button, flash
components/admin/catalog/*               one client form per entity
```

---

### Task 1: Admin form kit, navigation and helpers

**Files:**
- Create: `lib/slug.ts`, `lib/admin/form-data.ts`, `lib/admin/errors.ts`, `lib/admin/actor.ts`, `lib/admin/dates.ts`, `components/admin/fields.tsx`, `components/admin/use-admin-action.ts`, `components/admin/form-alert.tsx`, `components/admin/submit-button.tsx`, `components/admin/delete-button.tsx`, `components/admin/admin-nav.tsx`, `components/admin/page-header.tsx`, `components/admin/table.tsx`, `components/admin/flash.tsx`, `tests/unit/admin-helpers.test.ts`
- Modify: `components/dashboard/dashboard-shell.tsx` (optional `nav` prop), `components/dashboard/coming-soon-grid.tsx` (optional `href`), `app/admin/layout.tsx`, `app/admin/page.tsx`, `tests/helpers/next-cache-stub.ts` (add `updateTag`, `refresh`)

**Interfaces:**
- Produces:
  - `slugify(text: string): string`
  - `type AdminFormState = { ok?: boolean; at?: number; message?: string; error?: string; fieldErrors?: Record<string, string> }`
  - `formValues(fd: FormData, arrayFields?: string[]): Record<string, unknown>`
  - Zod helpers: `requiredText(label, max)`, `optionalText(max)`, `optionalSlug`, `checkbox`, `intField(label, min, max, fallback?)`, `optionalInt(label, min, max)`, `objectId`, `objectIdList`, `linesToList(s)`
  - `invalid(err: z.ZodError): AdminFormState`, `toFormError(err: unknown): AdminFormState` (rethrows unknown errors)
  - `class AdminRuleError extends Error`, `class FieldError extends Error { field: string }`, `class NotFoundError extends Error`, `rethrowDuplicate(err, field, message): never`
  - `type Actor = { id: string; role: Role }`, `adminActor(): Promise<Actor>`
  - `istDate(yyyyMmDd: string): Date`, `toDateInput(d: Date | null | undefined): string`
  - UI: `TextField`, `TextArea`, `NumberField`, `SelectField`, `CheckboxField`, `CheckboxGroup`, `DateField`; `useAdminAction(action, { resetOnSuccess? })`; `FormAlert`; `SubmitButton`; `DeleteButton`; `AdminNav`; `PageHeader`; `Table`/`Th`/`Td`; `Flash`; `StatusPill`

- [ ] **Step 1: Write the failing unit test**

`tests/unit/admin-helpers.test.ts`
```ts
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { slugify } from "@/lib/slug";
import { checkbox, formValues, intField, invalid, linesToList, optionalInt, optionalSlug, toFormError } from "@/lib/admin/form-data";
import { AdminRuleError, FieldError } from "@/lib/admin/errors";
import { istDate, toDateInput } from "@/lib/admin/dates";

describe("slugify", () => {
  it("makes URL-safe slugs", () => {
    expect(slugify("PAU CET Complete Course 2027")).toBe("pau-cet-complete-course-2027");
    expect(slugify("  Física & Química!! ")).toBe("fisica-quimica");
    expect(slugify("---")).toBe("");
    expect(slugify("a".repeat(120))).toHaveLength(80);
  });
});

describe("formValues", () => {
  it("collects strings and repeated fields", () => {
    const fd = new FormData();
    fd.append("name", "Biology");
    fd.append("examCategories", "a");
    fd.append("examCategories", "b");
    expect(formValues(fd, ["examCategories", "faculty"])).toEqual({ name: "Biology", examCategories: ["a", "b"], faculty: [] });
  });
});

describe("zod field helpers", () => {
  it("parses checkboxes, numbers and optional slugs", () => {
    const s = z.object({ on: checkbox, n: intField("Order", 0, 10, 0), m: optionalInt("MRP", 0, 100), slug: optionalSlug });
    expect(s.parse({ on: "on", n: "3", m: "", slug: "" })).toEqual({ on: true, n: 3, m: null, slug: "" });
    expect(s.parse({ n: "", m: "50", slug: "ok-slug" })).toEqual({ on: false, n: 0, m: 50, slug: "ok-slug" });
    expect(s.safeParse({ n: "11", m: "", slug: "" }).success).toBe(false);
    expect(s.safeParse({ n: "1", m: "", slug: "Bad Slug" }).success).toBe(false);
  });

  it("turns errors into form state", () => {
    const r = z.object({ name: z.string().min(1, "Name is required") }).safeParse({ name: "" });
    expect(invalid(r.error!)).toEqual({ error: "Please correct the highlighted fields.", fieldErrors: { name: "Name is required" } });
    expect(toFormError(new FieldError("slug", "Taken"))).toEqual({ error: "Please correct the highlighted fields.", fieldErrors: { slug: "Taken" } });
    expect(toFormError(new AdminRuleError("Blocked"))).toEqual({ error: "Blocked" });
    expect(() => toFormError(new Error("boom"))).toThrow("boom");
  });

  it("splits lines", () => {
    expect(linesToList(" a \n\n b\r\n")).toEqual(["a", "b"]);
  });
});

describe("IST dates", () => {
  it("round-trips date inputs in India time", () => {
    const d = istDate("2027-01-05");
    expect(d.toISOString()).toBe("2027-01-04T18:30:00.000Z");
    expect(toDateInput(d)).toBe("2027-01-05");
    expect(toDateInput(null)).toBe("");
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run tests/unit/admin-helpers.test.ts`
Expected: FAIL with "Cannot find package '@/lib/slug'".

- [ ] **Step 3: Implement the helpers**

`lib/slug.ts`
```ts
/** Lowercase, ASCII-only, hyphen-separated slug of at most 80 characters. */
export function slugify(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}
```

`lib/admin/errors.ts`
```ts
/** A business rule stopped the change (e.g. deleting a category that still has courses). Shown to the admin as-is. */
export class AdminRuleError extends Error {}

/** A problem with one field that only the database can detect (e.g. a duplicate slug). */
export class FieldError extends Error {
  constructor(public field: string, message: string) {
    super(message);
  }
}

export class NotFoundError extends Error {
  constructor(what = "This item") {
    super(`${what} no longer exists. It may have been deleted.`);
  }
}

/** Converts MongoDB's duplicate-key error (11000) into a FieldError; rethrows anything else. */
export function rethrowDuplicate(err: unknown, field: string, message: string): never {
  if (typeof err === "object" && err !== null && (err as { code?: number }).code === 11000) throw new FieldError(field, message);
  throw err;
}
```

`lib/admin/form-data.ts`
```ts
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
```

`lib/admin/actor.ts`
```ts
import { requireRole } from "@/lib/auth/session";
import type { Role } from "@/lib/auth/roles";

export type Actor = { id: string; role: Role };

/** For server actions: signed-out users are redirected to login, other roles to their dashboard. */
export async function adminActor(): Promise<Actor> {
  const user = await requireRole(["admin"], "/admin");
  return { id: user.id, role: user.role };
}
```

`lib/admin/dates.ts`
```ts
const IST_OFFSET_MS = 330 * 60 * 1000;

/** "2027-01-05" → midnight of that day in India. */
export function istDate(yyyyMmDd: string): Date {
  return new Date(`${yyyyMmDd}T00:00:00+05:30`);
}

/** Date → "YYYY-MM-DD" as seen in India, for <input type="date">. */
export function toDateInput(d: Date | null | undefined): string {
  if (!d) return "";
  return new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}
```

Add to `tests/helpers/next-cache-stub.ts`:
```ts
export function updateTag(): void {}
export function refresh(): void {}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/unit/admin-helpers.test.ts`
Expected: PASS (6 tests).

- [ ] **Step 5: The form kit**

`components/admin/fields.tsx`
```tsx
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const inputClass =
  "mt-1.5 block min-h-11 w-full rounded-lg border border-navy-200 bg-white px-3 py-2 text-navy-900 aria-[invalid=true]:border-red-500";

/** idPrefix keeps element ids unique when the same form renders several times on one page (e.g. one form per batch). */
type Base = { name: string; label: string; error?: string; hint?: string; className?: string; idPrefix?: string };

function a11y({ name, error, hint, idPrefix = "" }: Base) {
  const id = `${idPrefix}${name}`;
  const ids = [error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean).join(" ");
  return { id, name, "aria-invalid": error ? true : undefined, "aria-describedby": ids || undefined };
}

function Wrap({ name, label, error, hint, className, idPrefix = "", children }: Base & { children: ReactNode }) {
  const id = `${idPrefix}${name}`;
  return (
    <div className={className}>
      <label htmlFor={id} className="text-sm font-semibold text-navy-900">{label}</label>
      {children}
      {hint && <p id={`${id}-hint`} className="mt-1 text-xs text-slate-600">{hint}</p>}
      {error && <p id={`${id}-error`} className="mt-1 text-sm text-red-700">{error}</p>}
    </div>
  );
}

export function TextField(p: Base & { defaultValue?: string; required?: boolean; placeholder?: string; type?: "text" | "email" | "url" }) {
  return (
    <Wrap {...p}>
      <input {...a11y(p)} type={p.type ?? "text"} defaultValue={p.defaultValue} required={p.required} placeholder={p.placeholder} className={inputClass} />
    </Wrap>
  );
}

export function TextArea(p: Base & { defaultValue?: string; rows?: number; required?: boolean; placeholder?: string }) {
  return (
    <Wrap {...p}>
      <textarea {...a11y(p)} rows={p.rows ?? 4} defaultValue={p.defaultValue} required={p.required} placeholder={p.placeholder} className={cn(inputClass, "py-2.5")} />
    </Wrap>
  );
}

export function NumberField(p: Base & { defaultValue?: number | null; min?: number; max?: number; required?: boolean }) {
  return (
    <Wrap {...p}>
      <input {...a11y(p)} type="number" inputMode="numeric" step={1} min={p.min} max={p.max} defaultValue={p.defaultValue ?? ""} required={p.required} className={inputClass} />
    </Wrap>
  );
}

export function DateField(p: Base & { defaultValue?: string; required?: boolean }) {
  return (
    <Wrap {...p}>
      <input {...a11y(p)} type="date" defaultValue={p.defaultValue} required={p.required} className={inputClass} />
    </Wrap>
  );
}

export function SelectField(p: Base & { options: { value: string; label: string }[]; defaultValue?: string; required?: boolean; placeholder?: string }) {
  return (
    <Wrap {...p}>
      <select {...a11y(p)} defaultValue={p.defaultValue ?? ""} required={p.required} className={inputClass}>
        <option value="" disabled>{p.placeholder ?? "Choose…"}</option>
        {p.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </Wrap>
  );
}

export function CheckboxField({ name, label, defaultChecked, hint, idPrefix = "" }: { name: string; label: string; defaultChecked?: boolean; hint?: string; idPrefix?: string }) {
  const hintId = `${idPrefix}${name}-hint`;
  return (
    <div>
      <label className="flex min-h-11 items-center gap-3 text-sm font-medium text-navy-900">
        <input type="checkbox" name={name} defaultChecked={defaultChecked} className="h-5 w-5 accent-navy-900" aria-describedby={hint ? hintId : undefined} />
        {label}
      </label>
      {hint && <p id={hintId} className="-mt-1 text-xs text-slate-600">{hint}</p>}
    </div>
  );
}

export function CheckboxGroup({ name, legend, options, defaultValues = [], error }: { name: string; legend: string; options: { value: string; label: string }[]; defaultValues?: string[]; error?: string }) {
  return (
    <fieldset aria-describedby={error ? `${name}-error` : undefined}>
      <legend className="text-sm font-semibold text-navy-900">{legend}</legend>
      {options.length === 0 ? (
        <p className="mt-1.5 text-sm text-slate-600">Nothing to choose yet.</p>
      ) : (
        <div className="mt-1.5 grid gap-x-4 sm:grid-cols-2">
          {options.map((o) => (
            <label key={o.value} className="flex min-h-11 items-center gap-3 text-sm text-navy-900">
              <input type="checkbox" name={name} value={o.value} defaultChecked={defaultValues.includes(o.value)} className="h-5 w-5 accent-navy-900" />
              {o.label}
            </label>
          ))}
        </div>
      )}
      {error && <p id={`${name}-error`} className="mt-1 text-sm text-red-700">{error}</p>}
    </fieldset>
  );
}
```

`components/admin/use-admin-action.ts`
```ts
"use client";

import { startTransition, useActionState, useEffect, useRef, type FormEvent } from "react";
import type { AdminFormState } from "@/lib/admin/form-data";

type Action = (prev: AdminFormState, fd: FormData) => Promise<AdminFormState>;

/**
 * Submits through onSubmit instead of <form action>, because React 19 resets a form after every action,
 * which would wipe what the admin typed whenever validation fails. Forms reset only on success, and only when asked.
 */
export function useAdminAction(action: Action, opts: { resetOnSuccess?: boolean } = {}) {
  const [state, dispatch, pending] = useActionState<AdminFormState, FormData>(action, {});
  const ref = useRef<HTMLFormElement>(null);
  const { resetOnSuccess } = opts;
  useEffect(() => {
    if (resetOnSuccess && state.ok) ref.current?.reset();
  }, [state, resetOnSuccess]);
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => dispatch(fd));
  };
  return { state, pending, fe: state.fieldErrors ?? {}, formProps: { ref, onSubmit } };
}
```

`components/admin/form-alert.tsx`
```tsx
import type { AdminFormState } from "@/lib/admin/form-data";

export function FormAlert({ state }: { state: AdminFormState }) {
  if (state.error) return <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-800">{state.error}</p>;
  if (state.message) return <p className="rounded-lg bg-emerald-50 p-3 text-sm font-medium text-emerald-800">{state.message}</p>;
  return null;
}
```

`components/admin/submit-button.tsx`
```tsx
import { Button } from "@/components/ui/button";

export function SubmitButton({ pending, children, size = "md" }: { pending: boolean; children: React.ReactNode; size?: "sm" | "md" }) {
  return (
    <Button type="submit" size={size} disabled={pending} aria-disabled={pending}>
      {pending ? "Saving…" : children}
    </Button>
  );
}
```

`components/admin/delete-button.tsx`
```tsx
"use client";

import { Trash2 } from "lucide-react";
import { useAdminAction } from "./use-admin-action";
import type { AdminFormState } from "@/lib/admin/form-data";

export function DeleteButton({ action, id, confirmText, label = "Delete", fields = {} }: {
  action: (prev: AdminFormState, fd: FormData) => Promise<AdminFormState>;
  id: string;
  confirmText: string;
  label?: string;
  fields?: Record<string, string>;
}) {
  const { state, pending, formProps } = useAdminAction(action);
  return (
    <form
      ref={formProps.ref}
      onSubmit={(e) => {
        if (!window.confirm(confirmText)) {
          e.preventDefault();
          return;
        }
        formProps.onSubmit(e);
      }}
      className="inline-flex flex-col items-start gap-1"
    >
      <input type="hidden" name="id" value={id} />
      {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <button type="submit" disabled={pending} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60">
        <Trash2 className="h-4 w-4" aria-hidden /> {pending ? "Deleting…" : label}
      </button>
      {state.error && <p role="alert" className="max-w-xs text-sm text-red-700">{state.error}</p>}
    </form>
  );
}
```

`components/admin/admin-nav.tsx`
```tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/exam-categories", label: "Exam categories" },
  { href: "/admin/subjects", label: "Subjects & chapters" },
  { href: "/admin/courses", label: "Courses & batches" },
  { href: "/admin/faculty", label: "Faculty" },
];

export function AdminNav() {
  const path = usePathname();
  return (
    <nav aria-label="Admin" className="-mx-4 overflow-x-auto px-4">
      <ul className="flex gap-1 whitespace-nowrap">
        {ITEMS.map((i) => {
          const active = i.href === "/admin" ? path === "/admin" : path.startsWith(i.href);
          return (
            <li key={i.href}>
              <Link
                href={i.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold",
                  active ? "bg-navy-900 text-white" : "text-navy-800 hover:bg-navy-50",
                )}
              >
                {i.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
```

`components/admin/page-header.tsx`
```tsx
import type { ReactNode } from "react";

export function PageHeader({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-extrabold sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 text-slate-600">{description}</p>}
      </div>
      {action}
    </div>
  );
}
```

`components/admin/table.tsx`
```tsx
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Table({ caption, head, children }: { caption: string; head: ReactNode; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-navy-100 bg-white">
      <table className="w-full min-w-[40rem] text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="border-b border-navy-100 bg-navy-50/60 text-xs uppercase tracking-wider text-slate-600">
          <tr>{head}</tr>
        </thead>
        <tbody className="divide-y divide-navy-50">{children}</tbody>
      </table>
    </div>
  );
}

export function Th({ children, className }: { children?: ReactNode; className?: string }) {
  return <th scope="col" className={cn("px-4 py-3 font-semibold", className)}>{children}</th>;
}

export function Td({ children, className }: { children?: ReactNode; className?: string }) {
  return <td className={cn("px-4 py-3 align-middle text-navy-900", className)}>{children}</td>;
}

export function StatusPill({ on, onLabel = "Published", offLabel = "Hidden" }: { on: boolean; onLabel?: string; offLabel?: string }) {
  return (
    <span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold", on ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-700")}>
      {on ? onLabel : offLabel}
    </span>
  );
}
```

`components/admin/flash.tsx`
```tsx
const MESSAGES: Record<string, string> = { saved: "Saved.", created: "Created.", deleted: "Deleted." };

/** Shows a one-line confirmation after a redirect such as ?done=saved. */
export async function Flash({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const done = (await searchParams).done;
  const text = typeof done === "string" ? MESSAGES[done] : undefined;
  if (!text) return null;
  return <p role="status" className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm font-medium text-emerald-800">{text}</p>;
}
```

- [ ] **Step 6: Wire the navigation into the admin area**

In `components/dashboard/dashboard-shell.tsx`, accept `nav?: ReactNode` and render it as a second bar under the header, inside its own `<Suspense>` (the nav calls `usePathname()`, which must not block the static shell on dynamic routes such as `/admin/courses/[id]`):
```tsx
export function DashboardShell({ area, nav, children }: { area: string; nav?: ReactNode; children: ReactNode }) {
  // ...header unchanged...
  // directly after </header>:
  {nav && (
    <div className="border-b border-navy-100 bg-white">
      <Container className="py-2">
        <Suspense fallback={<div className="h-11" />}>{nav}</Suspense>
      </Container>
    </div>
  )}
```

`app/admin/layout.tsx` becomes:
```tsx
import { AdminNav } from "@/components/admin/admin-nav";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: "Admin dashboard", path: "/admin", noIndex: true });

// Everything here depends on the signed-in user, so navigations wait for the session.
export const instant = false;

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return <DashboardShell area="Admin" nav={<AdminNav />}>{children}</DashboardShell>;
}
```

In `components/dashboard/coming-soon-grid.tsx`, items gain an optional `href`. With an `href`, the card is a link (whole card clickable via the `after:absolute after:inset-0` pattern from `course-card.tsx`) and its footer says "Open →" in `text-gold-700` instead of "Coming soon":
```tsx
import Link from "next/link";
import type { LucideIcon } from "lucide-react";

export function ComingSoonGrid({ items }: { items: { title: string; description: string; icon: LucideIcon; href?: string }[] }) {
  return (
    <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map(({ title, description, icon: Icon, href }) => (
        <li key={title} className="relative rounded-2xl border border-navy-100 bg-white p-5 transition has-[a]:hover:border-gold-300 has-[a]:hover:shadow-md">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold-50 text-gold-700"><Icon className="h-5 w-5" aria-hidden /></span>
          <h2 className="mt-3 text-base font-bold">
            {href ? <Link href={href} className="after:absolute after:inset-0">{title}</Link> : title}
          </h2>
          <p className="mt-1 text-sm text-slate-600">{description}</p>
          <p className={href ? "mt-3 text-xs font-semibold uppercase tracking-wider text-gold-700" : "mt-3 text-xs font-semibold uppercase tracking-wider text-slate-500"}>
            {href ? "Open →" : "Coming soon"}
          </p>
        </li>
      ))}
    </ul>
  );
}
```

`app/admin/page.tsx` card list becomes (imports `GraduationCap`, `Layers`, `UserSquare` added from lucide-react):
```tsx
items={[
  { title: "Exam categories", description: "PAU CET, PPMET and the other exam groups.", icon: GraduationCap, href: "/admin/exam-categories" },
  { title: "Subjects & chapters", description: "Subjects, chapters and topics.", icon: Layers, href: "/admin/subjects" },
  { title: "Courses & batches", description: "Catalogue, prices and batches.", icon: BookOpen, href: "/admin/courses" },
  { title: "Faculty", description: "Teacher profiles and photos.", icon: UserSquare, href: "/admin/faculty" },
  { title: "Students", description: "Accounts, enrolments and consent.", icon: Users },
  { title: "Payments", description: "Online and offline payments.", icon: Receipt },
  { title: "Live classes", description: "Schedule classes and Meet links.", icon: CalendarClock },
  { title: "Website content", description: "Homepage, FAQs and resources.", icon: LayoutTemplate },
  { title: "Enquiries", description: "Admission and course enquiries.", icon: Inbox },
]}
```

- [ ] **Step 7: Lint, typecheck, commit**

```bash
npm run lint && npm run typecheck && npx vitest run tests/unit
git add lib/slug.ts lib/admin components/admin components/dashboard app/admin tests/unit/admin-helpers.test.ts tests/helpers/next-cache-stub.ts
git commit -m "feat(admin): form kit, admin navigation and shared helpers"
```

---

### Task 2: Image upload store

**Files:**
- Create: `lib/db/models/media-image.ts`, `lib/media/images.ts`, `app/media/[id]/route.ts`, `components/admin/image-field.tsx`, `tests/integration/images.test.ts`
- Modify: `lib/db/models/index.ts`, `next.config.ts`, `package.json` (add `sharp`)

**Interfaces:**
- Consumes: `connectDB`.
- Produces:
  - `MAX_UPLOAD_BYTES = 4 * 1024 * 1024`
  - `class ImageError extends Error`
  - `processImage(input: Buffer, maxEdge: number): Promise<{ data: Buffer; width: number; height: number }>`
  - `saveImage(file: File, opts: { maxEdge: number; actorId: string | null }): Promise<string>`, which returns `/media/<id>`
  - `readImage(id: string): Promise<{ data: Buffer; contentType: string } | null>`
  - `deleteImageByUrl(url: string | null | undefined): Promise<void>`, which only deletes `/media/<id>` URLs and ignores others
  - `imageFromForm(fd: FormData, name: string, current: string | null, opts: { maxEdge: number; actorId: string }): Promise<{ url: string | null; uploaded: string | null; replaced: string | null }>`
  - `<ImageField name label current maxEdgeHint />`. It posts the file as `<name>` and a remove checkbox as `<name>Remove`.

- [ ] **Step 1: Add sharp as a direct dependency**

Run: `npm install sharp@^0.35.6`
`sharp` is already present through Next.js. Listing it ourselves pins it and makes sure Netlify installs the Linux binary.

- [ ] **Step 2: Write the failing integration test**

`tests/integration/images.test.ts`
```ts
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { deleteImageByUrl, ImageError, imageFromForm, MAX_UPLOAD_BYTES, readImage, saveImage } from "@/lib/media/images";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const png = (w: number, h: number) => sharp({ create: { width: w, height: h, channels: 3, background: "#0b1f4b" } }).png().toBuffer();
const file = (buf: Buffer | string, name = "a.png", type = "image/png") => new File([buf], name, { type });

describe("image store", () => {
  it("resizes to WebP within the max edge and serves it back", async () => {
    const url = await saveImage(file(await png(3000, 1000)), { maxEdge: 1200, actorId: null });
    expect(url).toMatch(/^\/media\/[a-f0-9]{24}$/);
    const img = await readImage(url.split("/").pop()!);
    expect(img?.contentType).toBe("image/webp");
    const meta = await sharp(img!.data).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(["webp", 1200, 400]);
  });

  it("never enlarges small images", async () => {
    const url = await saveImage(file(await png(200, 100)), { maxEdge: 800, actorId: null });
    const meta = await sharp((await readImage(url.split("/").pop()!))!.data).metadata();
    expect([meta.width, meta.height]).toEqual([200, 100]);
  });

  it("rejects files that are not images, whatever their name", async () => {
    await expect(saveImage(file("hello", "evil.png"), { maxEdge: 800, actorId: null })).rejects.toBeInstanceOf(ImageError);
  });

  it("deletes only images it owns", async () => {
    const url = await saveImage(file(await png(10, 10)), { maxEdge: 800, actorId: null });
    await deleteImageByUrl("https://example.com/x.png");
    await deleteImageByUrl(url);
    expect(await readImage(url.split("/").pop()!)).toBeNull();
  });

  it("reads an ImageField submission: keep, replace, remove and size limit", async () => {
    const actor = { maxEdge: 800, actorId: "64b000000000000000000001" };
    const keep = await imageFromForm(new FormData(), "photo", "/media/aaaaaaaaaaaaaaaaaaaaaaaa", actor);
    expect(keep).toEqual({ url: "/media/aaaaaaaaaaaaaaaaaaaaaaaa", uploaded: null, replaced: null });

    const fd = new FormData();
    fd.append("photo", file(await png(50, 50)));
    const rep = await imageFromForm(fd, "photo", "/media/aaaaaaaaaaaaaaaaaaaaaaaa", actor);
    expect(rep.url).toBe(rep.uploaded);
    expect(rep.replaced).toBe("/media/aaaaaaaaaaaaaaaaaaaaaaaa");

    const rm = new FormData();
    rm.append("photoRemove", "on");
    expect(await imageFromForm(rm, "photo", "/media/aaaaaaaaaaaaaaaaaaaaaaaa", actor)).toEqual({ url: null, uploaded: null, replaced: "/media/aaaaaaaaaaaaaaaaaaaaaaaa" });

    const big = new FormData();
    big.append("photo", file(Buffer.alloc(MAX_UPLOAD_BYTES + 1)));
    await expect(imageFromForm(big, "photo", null, actor)).rejects.toThrow("4 MB");
  });
});
```

- [ ] **Step 3: Run it to verify it fails**

Run: `npx vitest run tests/integration/images.test.ts`
Expected: FAIL with "Cannot find package '@/lib/media/images'".

- [ ] **Step 4: Implement the model, store and route**

`lib/db/models/media-image.ts`
```ts
import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

/** Small images (faculty photos, course thumbnails) stored as WebP. Step 6 may move these to R2; pages only see URLs. */
const schema = new Schema(
  {
    data: { type: Buffer, required: true },
    contentType: { type: String, required: true },
    width: { type: Number, required: true },
    height: { type: Number, required: true },
    bytes: { type: Number, required: true },
    uploadedBy: { type: Schema.Types.ObjectId, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

export type MediaImageDoc = InferSchemaType<typeof schema>;
export const MediaImage: Model<MediaImageDoc> = (models.MediaImage as Model<MediaImageDoc>) ?? model<MediaImageDoc>("MediaImage", schema);
```
Add `export * from "./media-image";` to `lib/db/models/index.ts`.

`lib/media/images.ts`
```ts
import mongoose from "mongoose";
import sharp from "sharp";
import { connectDB } from "@/lib/db/connect";
import { MediaImage } from "@/lib/db/models";

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const ACCEPTED = new Set(["jpeg", "png", "webp"]);
const URL_RE = /^\/media\/([a-f0-9]{24})$/;

export class ImageError extends Error {}

/** Decodes any JPG/PNG/WebP (the bytes decide, not the file name), fixes rotation, strips metadata, fits within maxEdge, encodes WebP. */
export async function processImage(input: Buffer, maxEdge: number): Promise<{ data: Buffer; width: number; height: number }> {
  try {
    const img = sharp(input, { limitInputPixels: 40_000_000, failOn: "error" });
    const meta = await img.metadata();
    if (!meta.format || !ACCEPTED.has(meta.format)) throw new ImageError("unsupported");
    const { data, info } = await img
      .rotate()
      .resize({ width: maxEdge, height: maxEdge, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer({ resolveWithObject: true });
    return { data, width: info.width, height: info.height };
  } catch {
    throw new ImageError("This file is not a supported image. Use a JPG, PNG or WebP file.");
  }
}

export async function saveImage(file: File, opts: { maxEdge: number; actorId: string | null }): Promise<string> {
  if (file.size > MAX_UPLOAD_BYTES) throw new ImageError("Images must be 4 MB or smaller.");
  const out = await processImage(Buffer.from(await file.arrayBuffer()), opts.maxEdge);
  await connectDB();
  const doc = await MediaImage.create({
    data: out.data,
    contentType: "image/webp",
    width: out.width,
    height: out.height,
    bytes: out.data.length,
    uploadedBy: opts.actorId ? new mongoose.Types.ObjectId(opts.actorId) : null,
  });
  return `/media/${doc._id.toString()}`;
}

export async function readImage(id: string): Promise<{ data: Buffer; contentType: string } | null> {
  if (!/^[a-f0-9]{24}$/.test(id)) return null;
  await connectDB();
  const doc = await MediaImage.findById(id, { data: 1, contentType: 1 }).lean();
  return doc ? { data: Buffer.from(doc.data as Buffer), contentType: doc.contentType } : null;
}

export async function deleteImageByUrl(url: string | null | undefined): Promise<void> {
  const id = url?.match(URL_RE)?.[1];
  if (!id) return;
  await connectDB();
  await MediaImage.deleteOne({ _id: id });
}

/**
 * Reads an <ImageField> submission. The caller saves `url` on its record; on success it deletes `replaced`,
 * and on failure it deletes `uploaded` so no orphan is left behind.
 */
export async function imageFromForm(
  fd: FormData,
  name: string,
  current: string | null,
  opts: { maxEdge: number; actorId: string },
): Promise<{ url: string | null; uploaded: string | null; replaced: string | null }> {
  const file = fd.get(name);
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_UPLOAD_BYTES) throw new ImageError("Images must be 4 MB or smaller.");
    const uploaded = await saveImage(file, opts);
    return { url: uploaded, uploaded, replaced: current };
  }
  if (fd.get(`${name}Remove`) === "on") return { url: null, uploaded: null, replaced: current };
  return { url: current, uploaded: null, replaced: null };
}
```

`app/media/[id]/route.ts`
```ts
import { connection } from "next/server";
import { readImage } from "@/lib/media/images";

/** Images never change once stored (a new upload gets a new id), so browsers and the CDN may cache them for a year. */
export async function GET(_req: Request, ctx: RouteContext<"/media/[id]">) {
  await connection();
  const { id } = await ctx.params;
  const img = await readImage(id);
  if (!img) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(img.data), {
    headers: {
      "Content-Type": img.contentType,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
```

In `next.config.ts`, raise the server-action body limit so a 4 MB image plus the form fits. It stays under Netlify's 6 MB function request limit:
```ts
  experimental: {
    serverActions: { bodySizeLimit: "5mb" },
  },
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `npx vitest run tests/integration/images.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 6: The ImageField component**

`components/admin/image-field.tsx`
```tsx
"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

const MAX = 4 * 1024 * 1024;

export function ImageField({ name, label, current, hint, error }: { name: string; label: string; current: string | null; hint: string; error?: string }) {
  const [preview, setPreview] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const shown = preview ?? current;
  const message = localError ?? error;
  return (
    <div>
      <label htmlFor={name} className="text-sm font-semibold text-navy-900">{label}</label>
      <div className="mt-1.5 flex flex-wrap items-center gap-4">
        <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-navy-100 bg-navy-50 text-xs text-slate-600">
          {shown ? <Image src={shown} alt="" width={96} height={96} unoptimized className="h-full w-full object-cover" /> : "No image"}
        </div>
        <div className="min-w-0 flex-1">
          <input
            id={name}
            name={name}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-invalid={message ? true : undefined}
            aria-describedby={`${name}-hint${message ? ` ${name}-error` : ""}`}
            className="block w-full text-sm file:mr-3 file:min-h-11 file:rounded-lg file:border-0 file:bg-navy-900 file:px-4 file:font-semibold file:text-white"
            onChange={(e) => {
              const f = e.currentTarget.files?.[0];
              setLocalError(null);
              if (!f) return setPreview(null);
              if (f.size > MAX) {
                e.currentTarget.value = "";
                setPreview(null);
                return setLocalError("Images must be 4 MB or smaller.");
              }
              setPreview(URL.createObjectURL(f));
            }}
          />
          <p id={`${name}-hint`} className="mt-1 text-xs text-slate-600">{hint}</p>
          {current && (
            <label className="mt-1 flex min-h-11 items-center gap-2 text-sm text-navy-900">
              <input type="checkbox" name={`${name}Remove`} className="h-5 w-5 accent-navy-900" /> Remove the current image
            </label>
          )}
          {message && <p id={`${name}-error`} className="mt-1 text-sm text-red-700">{message}</p>}
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 7: Check the route manually, then commit**

With the dev server running, open `/media/000000000000000000000000`. It should return 404 with the text "Not found".
```bash
npm run lint && npm run typecheck
git add package.json package-lock.json next.config.ts lib/db/models lib/media app/media components/admin/image-field.tsx tests/integration/images.test.ts
git commit -m "feat(media): image upload store with WebP resizing and /media route"
```

---

### Task 3: Exam categories

**Files:**
- Create: `lib/admin/catalog/exam-categories.ts`, `app/admin/exam-categories/actions.ts`, `app/admin/exam-categories/page.tsx`, `app/admin/exam-categories/new/page.tsx`, `app/admin/exam-categories/[id]/page.tsx`, `components/admin/catalog/exam-category-form.tsx`, `tests/integration/admin-exam-categories.test.ts`

**Interfaces:**
- Consumes: Task 1 helpers, `writeAudit`, `CACHE_TAGS.catalog`.
- Produces:
  - `examCategorySchema`, `type ExamCategoryInput`
  - `type ExamCategoryRow = { id; name; shortName; slug; description; order; isPublished; courseCount }`
  - `listExamCategoriesAdmin(): Promise<ExamCategoryRow[]>`
  - `getExamCategoryAdmin(id): Promise<ExamCategoryRow | null>`
  - `createExamCategory(input, actor): Promise<string>`, `updateExamCategory(id, input, actor): Promise<void>`
  - `deleteExamCategory(id, actor): Promise<void>`. It throws `AdminRuleError` while courses use the category, and otherwise removes the category from subjects.
  - `examCategoryOptions(): Promise<{ value: string; label: string }[]>`, used by the subject and course forms.

- [ ] **Step 1: Write the failing integration test**

`tests/integration/admin-exam-categories.test.ts`
```ts
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { AuditLog, Course, ExamCategory, Subject } from "@/lib/db/models";
import { AdminRuleError, FieldError } from "@/lib/admin/errors";
import { createExamCategory, deleteExamCategory, examCategorySchema, listExamCategoriesAdmin, updateExamCategory } from "@/lib/admin/catalog/exam-categories";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const actor = { id: new mongoose.Types.ObjectId().toString(), role: "admin" as const };
const input = (over: Record<string, unknown> = {}) => examCategorySchema.parse({ name: "PAU CET", shortName: "PAU CET", slug: "", description: "", order: "1", isPublished: "on", ...over });

describe("exam category service", () => {
  it("creates with an automatic slug, lists unpublished ones too, and audits", async () => {
    const id = await createExamCategory(input({ isPublished: undefined }), actor);
    const rows = await listExamCategoriesAdmin();
    expect(rows).toMatchObject([{ id, slug: "pau-cet", isPublished: false, courseCount: 0 }]);
    expect(await AuditLog.countDocuments({ action: "exam_category.created", targetId: id })).toBe(1);
  });

  it("reports a duplicate slug on the slug field", async () => {
    await createExamCategory(input(), actor);
    await expect(createExamCategory(input({ name: "Other" , slug: "pau-cet" }), actor)).rejects.toBeInstanceOf(FieldError);
  });

  it("updates fields", async () => {
    const id = await createExamCategory(input(), actor);
    await updateExamCategory(id, input({ name: "PAU CET 2027", slug: "pau-cet", description: "New" }), actor);
    expect(await ExamCategory.findById(id).lean()).toMatchObject({ name: "PAU CET 2027", description: "New" });
    expect(await AuditLog.countDocuments({ action: "exam_category.updated" })).toBe(1);
  });

  it("refuses to delete a category that has courses, otherwise removes it from subjects", async () => {
    const id = await createExamCategory(input(), actor);
    await Subject.create({ name: "Biology", examCategories: [id] });
    await Course.create({ title: "C", slug: "c", examCategory: id, price: 1 });
    await expect(deleteExamCategory(id, actor)).rejects.toBeInstanceOf(AdminRuleError);
    await Course.deleteMany({});
    await deleteExamCategory(id, actor);
    expect(await ExamCategory.countDocuments()).toBe(0);
    expect((await Subject.findOne().lean())!.examCategories).toHaveLength(0);
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run tests/integration/admin-exam-categories.test.ts`
Expected: FAIL with "Cannot find package '@/lib/admin/catalog/exam-categories'".

- [ ] **Step 3: Implement the service**

`lib/admin/catalog/exam-categories.ts`
```ts
import { z } from "zod";
import { writeAudit } from "@/lib/audit/write-audit";
import { connectDB } from "@/lib/db/connect";
import { Course, ExamCategory, Subject } from "@/lib/db/models";
import { slugify } from "@/lib/slug";
import type { Actor } from "../actor";
import { AdminRuleError, FieldError, NotFoundError, rethrowDuplicate } from "../errors";
import { checkbox, intField, optionalSlug, optionalText, requiredText } from "../form-data";

export const examCategorySchema = z.object({
  name: requiredText("Name", 120),
  shortName: requiredText("Short name", 40),
  slug: optionalSlug,
  description: optionalText(2000),
  order: intField("Order", 0, 9999, 0),
  isPublished: checkbox,
});
export type ExamCategoryInput = z.infer<typeof examCategorySchema>;

export type ExamCategoryRow = {
  id: string; name: string; shortName: string; slug: string; description: string; order: number; isPublished: boolean; courseCount: number;
};

function toDoc(input: ExamCategoryInput) {
  const slug = input.slug || slugify(input.name);
  if (!slug) throw new FieldError("slug", "Enter a slug using letters or numbers");
  return { ...input, slug };
}

const audit = (actor: Actor, action: string, id: string, meta: Record<string, unknown> = {}) =>
  writeAudit({ actorId: actor.id, actorRole: actor.role, action: `exam_category.${action}`, targetType: "exam_category", targetId: id, meta });

export async function listExamCategoriesAdmin(): Promise<ExamCategoryRow[]> {
  await connectDB();
  const [rows, counts] = await Promise.all([
    ExamCategory.find().sort({ order: 1, name: 1 }).lean(),
    Course.aggregate<{ _id: unknown; n: number }>([{ $group: { _id: "$examCategory", n: { $sum: 1 } } }]),
  ]);
  const byId = new Map(counts.map((c) => [String(c._id), c.n]));
  return rows.map((r) => ({
    id: r._id.toString(),
    name: r.name,
    shortName: r.shortName,
    slug: r.slug,
    description: r.description ?? "",
    order: r.order ?? 0,
    isPublished: r.isPublished ?? true,
    courseCount: byId.get(r._id.toString()) ?? 0,
  }));
}

export async function getExamCategoryAdmin(id: string): Promise<ExamCategoryRow | null> {
  return (await listExamCategoriesAdmin()).find((r) => r.id === id) ?? null;
}

export async function examCategoryOptions(): Promise<{ value: string; label: string }[]> {
  return (await listExamCategoriesAdmin()).map((c) => ({ value: c.id, label: c.isPublished ? c.name : `${c.name} (hidden)` }));
}

export async function createExamCategory(input: ExamCategoryInput, actor: Actor): Promise<string> {
  await connectDB();
  try {
    const doc = await ExamCategory.create(toDoc(input));
    await audit(actor, "created", doc._id.toString(), { name: doc.name });
    return doc._id.toString();
  } catch (err) {
    rethrowDuplicate(err, "slug", "Another exam category already uses this slug");
  }
}

export async function updateExamCategory(id: string, input: ExamCategoryInput, actor: Actor): Promise<void> {
  await connectDB();
  try {
    const res = await ExamCategory.updateOne({ _id: id }, { $set: toDoc(input) });
    if (res.matchedCount === 0) throw new NotFoundError("This exam category");
  } catch (err) {
    if (err instanceof NotFoundError) throw err;
    rethrowDuplicate(err, "slug", "Another exam category already uses this slug");
  }
  await audit(actor, "updated", id, { name: input.name });
}

export async function deleteExamCategory(id: string, actor: Actor): Promise<void> {
  await connectDB();
  const courses = await Course.countDocuments({ examCategory: id });
  if (courses > 0) {
    throw new AdminRuleError(`This category has ${courses} course${courses === 1 ? "" : "s"}. Move or delete them first, or untick "Published" to hide the category.`);
  }
  const res = await ExamCategory.deleteOne({ _id: id });
  if (res.deletedCount === 0) throw new NotFoundError("This exam category");
  await Subject.updateMany({ examCategories: id }, { $pull: { examCategories: id } });
  await audit(actor, "deleted", id);
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/integration/admin-exam-categories.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Actions, form and pages**

`app/admin/exam-categories/actions.ts`
```ts
"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { adminActor } from "@/lib/admin/actor";
import { createExamCategory, deleteExamCategory, examCategorySchema, updateExamCategory } from "@/lib/admin/catalog/exam-categories";
import { formValues, invalid, toFormError, type AdminFormState } from "@/lib/admin/form-data";
import { CACHE_TAGS } from "@/lib/content/cache-tags";

export async function saveExamCategory(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const parsed = examCategorySchema.safeParse(formValues(fd));
  if (!parsed.success) return invalid(parsed.error);
  const id = String(fd.get("id") ?? "");
  try {
    if (id) await updateExamCategory(id, parsed.data, actor);
    else await createExamCategory(parsed.data, actor);
  } catch (err) {
    return toFormError(err);
  }
  updateTag(CACHE_TAGS.catalog);
  redirect(`/admin/exam-categories?done=${id ? "saved" : "created"}`);
}

export async function removeExamCategory(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  try {
    await deleteExamCategory(String(fd.get("id")), actor);
  } catch (err) {
    return toFormError(err);
  }
  updateTag(CACHE_TAGS.catalog);
  redirect("/admin/exam-categories?done=deleted");
}
```

`components/admin/catalog/exam-category-form.tsx`
```tsx
"use client";

import { saveExamCategory } from "@/app/admin/exam-categories/actions";
import { CheckboxField, NumberField, TextArea, TextField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import type { ExamCategoryRow } from "@/lib/admin/catalog/exam-categories";

export function ExamCategoryForm({ initial }: { initial?: ExamCategoryRow }) {
  const { state, pending, fe, formProps } = useAdminAction(saveExamCategory);
  return (
    <form {...formProps} className="grid max-w-2xl gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:p-6">
      <FormAlert state={state} />
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <TextField name="name" label="Name" defaultValue={initial?.name} required error={fe.name} />
      <TextField name="shortName" label="Short name" defaultValue={initial?.shortName} required error={fe.shortName} hint="Shown on course cards, e.g. PAU CET." />
      <TextField name="slug" label="Web address (slug)" defaultValue={initial?.slug} error={fe.slug} hint="Leave blank to make one from the name. Changing it breaks old links." />
      <TextArea name="description" label="Description" defaultValue={initial?.description} error={fe.description} />
      <NumberField name="order" label="Display order" defaultValue={initial?.order ?? 0} min={0} max={9999} error={fe.order} hint="Lower numbers appear first." />
      <CheckboxField name="isPublished" label="Published (visible on the website)" defaultChecked={initial?.isPublished ?? true} />
      <div><SubmitButton pending={pending}>{initial ? "Save changes" : "Create category"}</SubmitButton></div>
    </form>
  );
}
```

`app/admin/exam-categories/page.tsx`
```tsx
import Link from "next/link";
import { Plus } from "lucide-react";
import { Flash } from "@/components/admin/flash";
import { PageHeader } from "@/components/admin/page-header";
import { StatusPill, Table, Td, Th } from "@/components/admin/table";
import { ButtonLink } from "@/components/ui/button";
import { listExamCategoriesAdmin } from "@/lib/admin/catalog/exam-categories";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function ExamCategoriesPage({ searchParams }: PageProps<"/admin/exam-categories">) {
  await requireRole(["admin"], "/admin/exam-categories");
  const rows = await listExamCategoriesAdmin();
  return (
    <>
      <PageHeader
        title="Exam categories"
        description="The exam groups students choose from, such as PAU CET and PPMET."
        action={<ButtonLink href="/admin/exam-categories/new"><Plus className="h-4 w-4" aria-hidden /> New category</ButtonLink>}
      />
      <Flash searchParams={searchParams} />
      <Table caption="Exam categories" head={<><Th>Name</Th><Th>Slug</Th><Th>Courses</Th><Th>Order</Th><Th>Status</Th></>}>
        {rows.map((r) => (
          <tr key={r.id}>
            <Td><Link href={`/admin/exam-categories/${r.id}`} className="font-semibold text-navy-900 underline-offset-2 hover:underline">{r.name}</Link></Td>
            <Td className="text-slate-600">{r.slug}</Td>
            <Td>{r.courseCount}</Td>
            <Td>{r.order}</Td>
            <Td><StatusPill on={r.isPublished} /></Td>
          </tr>
        ))}
      </Table>
    </>
  );
}
```

`app/admin/exam-categories/new/page.tsx`
```tsx
import { ExamCategoryForm } from "@/components/admin/catalog/exam-category-form";
import { PageHeader } from "@/components/admin/page-header";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function NewExamCategoryPage() {
  await requireRole(["admin"], "/admin/exam-categories/new");
  return (
    <>
      <PageHeader title="New exam category" />
      <ExamCategoryForm />
    </>
  );
}
```

`app/admin/exam-categories/[id]/page.tsx`
```tsx
import { notFound } from "next/navigation";
import { removeExamCategory } from "../actions";
import { ExamCategoryForm } from "@/components/admin/catalog/exam-category-form";
import { DeleteButton } from "@/components/admin/delete-button";
import { PageHeader } from "@/components/admin/page-header";
import { getExamCategoryAdmin } from "@/lib/admin/catalog/exam-categories";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function EditExamCategoryPage({ params }: PageProps<"/admin/exam-categories/[id]">) {
  const { id } = await params;
  await requireRole(["admin"], `/admin/exam-categories/${id}`);
  const row = /^[a-f0-9]{24}$/.test(id) ? await getExamCategoryAdmin(id) : null;
  if (!row) notFound();
  return (
    <>
      <PageHeader title={row.name} description={`${row.courseCount} course${row.courseCount === 1 ? "" : "s"} in this category.`} />
      <ExamCategoryForm initial={row} />
      <div className="mt-6">
        <DeleteButton action={removeExamCategory} id={row.id} label="Delete category" confirmText={`Delete "${row.name}"? This cannot be undone.`} />
      </div>
    </>
  );
}
```

- [ ] **Step 6: Check it in the browser, then commit**

Log in as `admin@example.com` (the code is in `/api/dev/outbox?to=admin@example.com`). Then:
1. Create a category with a blank slug. The list should show the generated slug.
2. Edit it. The list should show "Saved."
3. Delete a seeded category that has courses. The rule message should appear under the button.

Then `npm run lint && npm run typecheck`, and commit:
```bash
git add lib/admin/catalog/exam-categories.ts app/admin/exam-categories components/admin/catalog/exam-category-form.tsx tests/integration/admin-exam-categories.test.ts
git commit -m "feat(admin): manage exam categories"
```

If the build check (Task 8) reports a blocking `params` read on `[id]` pages, keep the `params` await inside the page component as written. The shell already wraps children in `<Suspense>`.

---

### Task 4: Subjects, chapters and topics

**Files:**
- Create: `lib/db/models/chapter.ts`, `lib/db/models/topic.ts`, `lib/admin/catalog/subjects.ts`, `lib/admin/catalog/chapters.ts`, `app/admin/subjects/actions.ts`, `app/admin/subjects/page.tsx`, `app/admin/subjects/new/page.tsx`, `app/admin/subjects/[id]/page.tsx`, `components/admin/catalog/subject-form.tsx`, `components/admin/catalog/chapter-manager.tsx`, `tests/integration/admin-subjects.test.ts`
- Modify: `lib/db/models/index.ts`

**Interfaces:**
- Consumes: `examCategoryOptions()` (Task 3), Task 1 helpers.
- Produces:
  - `subjectSchema`, `type SubjectRow = { id; name; examCategoryIds: string[]; examCategoryNames: string[]; chapterCount; courseCount }`
  - `listSubjectsAdmin()`, `getSubjectAdmin(id)`, `createSubject(input, actor)`, `updateSubject(id, input, actor)`
  - `deleteSubject(id, actor)`. It is blocked while courses use the subject; otherwise it deletes the subject's chapters and topics too.
  - `subjectOptions(): Promise<{ value; label }[]>`
  - `chapterSchema` (`{ name, order }`), `type ChapterTree = { id; name; order; topics: { id; name; order }[] }[]`
  - `listChapterTree(subjectId): Promise<ChapterTree>`
  - `createChapter(subjectId, input, actor)`, `updateChapter(id, input, actor)`, `deleteChapter(id, actor)` (which also deletes its topics)
  - `createTopic(chapterId, input, actor)`, `updateTopic(id, input, actor)`, `deleteTopic(id, actor)`

- [ ] **Step 1: Write the failing integration test**

`tests/integration/admin-subjects.test.ts`
```ts
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { Chapter, Course, ExamCategory, Topic } from "@/lib/db/models";
import { AdminRuleError, FieldError } from "@/lib/admin/errors";
import { createSubject, deleteSubject, listSubjectsAdmin, subjectSchema, updateSubject } from "@/lib/admin/catalog/subjects";
import { chapterSchema, createChapter, createTopic, deleteChapter, listChapterTree, updateChapter } from "@/lib/admin/catalog/chapters";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const actor = { id: new mongoose.Types.ObjectId().toString(), role: "admin" as const };

describe("subjects, chapters and topics", () => {
  it("creates a subject linked to categories and rejects duplicate names", async () => {
    const cat = await ExamCategory.create({ name: "PAU CET", shortName: "PAU CET", slug: "pau-cet" });
    const id = await createSubject(subjectSchema.parse({ name: "Biology", examCategories: [cat._id.toString()] }), actor);
    expect(await listSubjectsAdmin()).toMatchObject([{ id, name: "Biology", examCategoryNames: ["PAU CET"], chapterCount: 0 }]);
    await expect(createSubject(subjectSchema.parse({ name: "Biology", examCategories: [] }), actor)).rejects.toBeInstanceOf(FieldError);
    await updateSubject(id, subjectSchema.parse({ name: "Biology (Botany + Zoology)", examCategories: [] }), actor);
    expect((await listSubjectsAdmin())[0]).toMatchObject({ name: "Biology (Botany + Zoology)", examCategoryNames: [] });
  });

  it("builds an ordered chapter tree and cascades deletes", async () => {
    const sid = await createSubject(subjectSchema.parse({ name: "Chemistry", examCategories: [] }), actor);
    const c2 = await createChapter(sid, chapterSchema.parse({ name: "Organic", order: "2" }), actor);
    const c1 = await createChapter(sid, chapterSchema.parse({ name: "Atomic structure", order: "1" }), actor);
    await createTopic(c1, chapterSchema.parse({ name: "Bohr model", order: "1" }), actor);
    await expect(createChapter(sid, chapterSchema.parse({ name: "Organic", order: "3" }), actor)).rejects.toBeInstanceOf(FieldError);
    await updateChapter(c2, chapterSchema.parse({ name: "Organic chemistry", order: "2" }), actor);
    expect(await listChapterTree(sid)).toMatchObject([
      { id: c1, name: "Atomic structure", topics: [{ name: "Bohr model" }] },
      { id: c2, name: "Organic chemistry", topics: [] },
    ]);
    await deleteChapter(c1, actor);
    expect(await Topic.countDocuments()).toBe(0);
    await deleteSubject(sid, actor);
    expect(await Chapter.countDocuments()).toBe(0);
  });

  it("refuses to delete a subject used by a course", async () => {
    const cat = await ExamCategory.create({ name: "X", shortName: "X", slug: "x" });
    const sid = await createSubject(subjectSchema.parse({ name: "Physics", examCategories: [] }), actor);
    await Course.create({ title: "C", slug: "c", examCategory: cat._id, price: 1, subjects: [sid] });
    await expect(deleteSubject(sid, actor)).rejects.toBeInstanceOf(AdminRuleError);
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run tests/integration/admin-subjects.test.ts`
Expected: FAIL with "Cannot find package '@/lib/admin/catalog/subjects'".

- [ ] **Step 3: Implement the models and services**

`lib/db/models/chapter.ts`
```ts
import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const schema = new Schema(
  {
    subject: { type: Schema.Types.ObjectId, ref: "Subject", required: true },
    name: { type: String, required: true, trim: true },
    order: { type: Number, default: 0 },
  },
  { timestamps: true },
);
schema.index({ subject: 1, name: 1 }, { unique: true });

export type ChapterDoc = InferSchemaType<typeof schema>;
export const Chapter: Model<ChapterDoc> = (models.Chapter as Model<ChapterDoc>) ?? model<ChapterDoc>("Chapter", schema);
```

`lib/db/models/topic.ts`
```ts
import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const schema = new Schema(
  {
    chapter: { type: Schema.Types.ObjectId, ref: "Chapter", required: true },
    name: { type: String, required: true, trim: true },
    order: { type: Number, default: 0 },
  },
  { timestamps: true },
);
schema.index({ chapter: 1, name: 1 }, { unique: true });

export type TopicDoc = InferSchemaType<typeof schema>;
export const Topic: Model<TopicDoc> = (models.Topic as Model<TopicDoc>) ?? model<TopicDoc>("Topic", schema);
```
Add `export * from "./chapter";` and `export * from "./topic";` to the models index.

`lib/admin/catalog/subjects.ts`
```ts
import { z } from "zod";
import { writeAudit } from "@/lib/audit/write-audit";
import { connectDB } from "@/lib/db/connect";
import { Chapter, Course, ExamCategory, Subject, Topic } from "@/lib/db/models";
import type { Actor } from "../actor";
import { AdminRuleError, NotFoundError, rethrowDuplicate } from "../errors";
import { objectIdList, requiredText } from "../form-data";

export const subjectSchema = z.object({ name: requiredText("Name", 120), examCategories: objectIdList });
export type SubjectInput = z.infer<typeof subjectSchema>;

export type SubjectRow = { id: string; name: string; examCategoryIds: string[]; examCategoryNames: string[]; chapterCount: number; courseCount: number };

const audit = (actor: Actor, action: string, id: string, meta: Record<string, unknown> = {}) =>
  writeAudit({ actorId: actor.id, actorRole: actor.role, action: `subject.${action}`, targetType: "subject", targetId: id, meta });

const DUPLICATE = "A subject with this name already exists";

export async function listSubjectsAdmin(): Promise<SubjectRow[]> {
  await connectDB();
  const [subjects, cats, chapters, courses] = await Promise.all([
    Subject.find().sort({ name: 1 }).lean(),
    ExamCategory.find({}, { name: 1 }).lean(),
    Chapter.aggregate<{ _id: unknown; n: number }>([{ $group: { _id: "$subject", n: { $sum: 1 } } }]),
    Course.aggregate<{ _id: unknown; n: number }>([{ $unwind: "$subjects" }, { $group: { _id: "$subjects", n: { $sum: 1 } } }]),
  ]);
  const catName = new Map(cats.map((c) => [c._id.toString(), c.name]));
  const chapterCount = new Map(chapters.map((c) => [String(c._id), c.n]));
  const courseCount = new Map(courses.map((c) => [String(c._id), c.n]));
  return subjects.map((s) => {
    const ids = (s.examCategories ?? []).map(String).filter((id) => catName.has(id));
    return {
      id: s._id.toString(),
      name: s.name,
      examCategoryIds: ids,
      examCategoryNames: ids.map((id) => catName.get(id)!),
      chapterCount: chapterCount.get(s._id.toString()) ?? 0,
      courseCount: courseCount.get(s._id.toString()) ?? 0,
    };
  });
}

export async function getSubjectAdmin(id: string): Promise<SubjectRow | null> {
  return (await listSubjectsAdmin()).find((s) => s.id === id) ?? null;
}

export async function subjectOptions(): Promise<{ value: string; label: string }[]> {
  await connectDB();
  return (await Subject.find({}, { name: 1 }).sort({ name: 1 }).lean()).map((s) => ({ value: s._id.toString(), label: s.name }));
}

export async function createSubject(input: SubjectInput, actor: Actor): Promise<string> {
  await connectDB();
  try {
    const doc = await Subject.create(input);
    await audit(actor, "created", doc._id.toString(), { name: input.name });
    return doc._id.toString();
  } catch (err) {
    rethrowDuplicate(err, "name", DUPLICATE);
  }
}

export async function updateSubject(id: string, input: SubjectInput, actor: Actor): Promise<void> {
  await connectDB();
  try {
    const res = await Subject.updateOne({ _id: id }, { $set: input });
    if (res.matchedCount === 0) throw new NotFoundError("This subject");
  } catch (err) {
    if (err instanceof NotFoundError) throw err;
    rethrowDuplicate(err, "name", DUPLICATE);
  }
  await audit(actor, "updated", id, { name: input.name });
}

/** Deletes the subject with its chapters and topics. Later steps (question bank, materials) must add their own checks here. */
export async function deleteSubject(id: string, actor: Actor): Promise<void> {
  await connectDB();
  const courses = await Course.countDocuments({ subjects: id });
  if (courses > 0) throw new AdminRuleError(`This subject is used by ${courses} course${courses === 1 ? "" : "s"}. Remove it from them first.`);
  const res = await Subject.deleteOne({ _id: id });
  if (res.deletedCount === 0) throw new NotFoundError("This subject");
  const chapterIds = (await Chapter.find({ subject: id }, { _id: 1 }).lean()).map((c) => c._id);
  await Topic.deleteMany({ chapter: { $in: chapterIds } });
  await Chapter.deleteMany({ subject: id });
  await audit(actor, "deleted", id, { chapters: chapterIds.length });
}
```

`lib/admin/catalog/chapters.ts`
```ts
import { z } from "zod";
import { writeAudit } from "@/lib/audit/write-audit";
import { connectDB } from "@/lib/db/connect";
import { Chapter, Subject, Topic } from "@/lib/db/models";
import type { Actor } from "../actor";
import { NotFoundError, rethrowDuplicate } from "../errors";
import { intField, requiredText } from "../form-data";

/** Chapters and topics share one shape: a name and a display order. */
export const chapterSchema = z.object({ name: requiredText("Name", 160), order: intField("Order", 0, 9999, 0) });
export type ChapterInput = z.infer<typeof chapterSchema>;

export type ChapterTree = { id: string; name: string; order: number; topics: { id: string; name: string; order: number }[] }[];

const audit = (actor: Actor, kind: "chapter" | "topic", action: string, id: string, meta: Record<string, unknown> = {}) =>
  writeAudit({ actorId: actor.id, actorRole: actor.role, action: `${kind}.${action}`, targetType: kind, targetId: id, meta });

export async function listChapterTree(subjectId: string): Promise<ChapterTree> {
  await connectDB();
  const chapters = await Chapter.find({ subject: subjectId }).sort({ order: 1, name: 1 }).lean();
  const topics = await Topic.find({ chapter: { $in: chapters.map((c) => c._id) } }).sort({ order: 1, name: 1 }).lean();
  return chapters.map((c) => ({
    id: c._id.toString(),
    name: c.name,
    order: c.order ?? 0,
    topics: topics.filter((t) => t.chapter.toString() === c._id.toString()).map((t) => ({ id: t._id.toString(), name: t.name, order: t.order ?? 0 })),
  }));
}

export async function createChapter(subjectId: string, input: ChapterInput, actor: Actor): Promise<string> {
  await connectDB();
  if (!(await Subject.exists({ _id: subjectId }))) throw new NotFoundError("This subject");
  try {
    const doc = await Chapter.create({ subject: subjectId, ...input });
    await audit(actor, "chapter", "created", doc._id.toString(), { name: input.name });
    return doc._id.toString();
  } catch (err) {
    rethrowDuplicate(err, "name", "This subject already has a chapter with this name");
  }
}

export async function updateChapter(id: string, input: ChapterInput, actor: Actor): Promise<void> {
  await connectDB();
  try {
    const res = await Chapter.updateOne({ _id: id }, { $set: input });
    if (res.matchedCount === 0) throw new NotFoundError("This chapter");
  } catch (err) {
    if (err instanceof NotFoundError) throw err;
    rethrowDuplicate(err, "name", "This subject already has a chapter with this name");
  }
  await audit(actor, "chapter", "updated", id, { name: input.name });
}

export async function deleteChapter(id: string, actor: Actor): Promise<void> {
  await connectDB();
  const res = await Chapter.deleteOne({ _id: id });
  if (res.deletedCount === 0) throw new NotFoundError("This chapter");
  const topics = await Topic.deleteMany({ chapter: id });
  await audit(actor, "chapter", "deleted", id, { topics: topics.deletedCount });
}

export async function createTopic(chapterId: string, input: ChapterInput, actor: Actor): Promise<string> {
  await connectDB();
  if (!(await Chapter.exists({ _id: chapterId }))) throw new NotFoundError("This chapter");
  try {
    const doc = await Topic.create({ chapter: chapterId, ...input });
    await audit(actor, "topic", "created", doc._id.toString(), { name: input.name });
    return doc._id.toString();
  } catch (err) {
    rethrowDuplicate(err, "name", "This chapter already has a topic with this name");
  }
}

export async function updateTopic(id: string, input: ChapterInput, actor: Actor): Promise<void> {
  await connectDB();
  try {
    const res = await Topic.updateOne({ _id: id }, { $set: input });
    if (res.matchedCount === 0) throw new NotFoundError("This topic");
  } catch (err) {
    if (err instanceof NotFoundError) throw err;
    rethrowDuplicate(err, "name", "This chapter already has a topic with this name");
  }
  await audit(actor, "topic", "updated", id, { name: input.name });
}

export async function deleteTopic(id: string, actor: Actor): Promise<void> {
  await connectDB();
  const res = await Topic.deleteOne({ _id: id });
  if (res.deletedCount === 0) throw new NotFoundError("This topic");
  await audit(actor, "topic", "deleted", id);
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/integration/admin-subjects.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Actions**

`app/admin/subjects/actions.ts`
```ts
"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { adminActor } from "@/lib/admin/actor";
import { chapterSchema, createChapter, createTopic, deleteChapter, deleteTopic, updateChapter, updateTopic } from "@/lib/admin/catalog/chapters";
import { createSubject, deleteSubject, subjectSchema, updateSubject } from "@/lib/admin/catalog/subjects";
import { formValues, invalid, toFormError, type AdminFormState } from "@/lib/admin/form-data";
import { CACHE_TAGS } from "@/lib/content/cache-tags";

export async function saveSubject(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const parsed = subjectSchema.safeParse(formValues(fd, ["examCategories"]));
  if (!parsed.success) return invalid(parsed.error);
  const id = String(fd.get("id") ?? "");
  let newId = id;
  try {
    if (id) await updateSubject(id, parsed.data, actor);
    else newId = await createSubject(parsed.data, actor);
  } catch (err) {
    return toFormError(err);
  }
  updateTag(CACHE_TAGS.catalog); // course pages list subject names
  if (id) {
    refresh();
    return { ok: true, at: Date.now(), message: "Saved." };
  }
  redirect(`/admin/subjects/${newId}?done=created`);
}

export async function removeSubject(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  try {
    await deleteSubject(String(fd.get("id")), actor);
  } catch (err) {
    return toFormError(err);
  }
  updateTag(CACHE_TAGS.catalog);
  redirect("/admin/subjects?done=deleted");
}

/** One action for chapters and topics: kind = "chapter" | "topic"; parentId is the subject (chapter) or chapter (topic). */
export async function saveOutlineItem(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const parsed = chapterSchema.safeParse(formValues(fd));
  if (!parsed.success) return invalid(parsed.error);
  const kind = fd.get("kind") === "topic" ? "topic" : "chapter";
  const id = String(fd.get("id") ?? "");
  const parentId = String(fd.get("parentId") ?? "");
  try {
    if (kind === "chapter") {
      if (id) await updateChapter(id, parsed.data, actor);
      else await createChapter(parentId, parsed.data, actor);
    } else {
      if (id) await updateTopic(id, parsed.data, actor);
      else await createTopic(parentId, parsed.data, actor);
    }
  } catch (err) {
    return toFormError(err);
  }
  refresh();
  return { ok: true, at: Date.now(), message: id ? "Saved." : "Added." };
}

export async function removeOutlineItem(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  try {
    if (fd.get("kind") === "topic") await deleteTopic(String(fd.get("id")), actor);
    else await deleteChapter(String(fd.get("id")), actor);
  } catch (err) {
    return toFormError(err);
  }
  refresh();
  return { ok: true, at: Date.now() };
}
```

- [ ] **Step 6: Forms and pages**

`components/admin/catalog/subject-form.tsx`
```tsx
"use client";

import { saveSubject } from "@/app/admin/subjects/actions";
import { CheckboxGroup, TextField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import type { SubjectRow } from "@/lib/admin/catalog/subjects";

export function SubjectForm({ initial, categories }: { initial?: SubjectRow; categories: { value: string; label: string }[] }) {
  const { state, pending, fe, formProps } = useAdminAction(saveSubject);
  return (
    <form {...formProps} className="grid max-w-2xl gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:p-6">
      <FormAlert state={state} />
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <TextField name="name" label="Subject name" defaultValue={initial?.name} required error={fe.name} />
      <CheckboxGroup name="examCategories" legend="Exam categories" options={categories} defaultValues={initial?.examCategoryIds} error={fe.examCategories} />
      <div><SubmitButton pending={pending}>{initial ? "Save subject" : "Create subject"}</SubmitButton></div>
    </form>
  );
}
```

`components/admin/catalog/chapter-manager.tsx`
```tsx
"use client";

import { removeOutlineItem, saveOutlineItem } from "@/app/admin/subjects/actions";
import { DeleteButton } from "@/components/admin/delete-button";
import { inputClass } from "@/components/admin/fields";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import type { ChapterTree } from "@/lib/admin/catalog/chapters";
import { cn } from "@/lib/utils";

type Kind = "chapter" | "topic";

/** One inline row: name + order + Save. With no id it is an "Add" row that clears itself after success. */
function OutlineRow({ kind, parentId, id, name, order, label }: { kind: Kind; parentId: string; id?: string; name?: string; order?: number; label: string }) {
  const { state, pending, fe, formProps } = useAdminAction(saveOutlineItem, { resetOnSuccess: !id });
  const base = `${kind}-${id ?? `new-${parentId}`}`;
  return (
    <form {...formProps} className="flex flex-wrap items-start gap-2">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="parentId" value={parentId} />
      {id && <input type="hidden" name="id" value={id} />}
      <div className="min-w-48 flex-1">
        <label htmlFor={`${base}-name`} className="sr-only">{label}</label>
        <input id={`${base}-name`} name="name" defaultValue={name} required placeholder={label} aria-invalid={fe.name ? true : undefined} className={cn(inputClass, "mt-0")} />
      </div>
      <div className="w-24">
        <label htmlFor={`${base}-order`} className="sr-only">Order for {label}</label>
        <input id={`${base}-order`} name="order" type="number" min={0} max={9999} defaultValue={order ?? 0} className={cn(inputClass, "mt-0")} />
      </div>
      <SubmitButton pending={pending} size="sm">{id ? "Save" : "Add"}</SubmitButton>
      {(state.error || fe.name) && <p role="alert" className="basis-full text-sm text-red-700">{fe.name ?? state.error}</p>}
    </form>
  );
}

export function ChapterManager({ subjectId, tree }: { subjectId: string; tree: ChapterTree }) {
  return (
    <section aria-labelledby="chapters-heading" className="mt-10">
      <h2 id="chapters-heading" className="text-xl font-bold">Chapters and topics</h2>
      <p className="mt-1 text-sm text-slate-600">Order decides the display order (lower first). Deleting a chapter also deletes its topics.</p>
      <ol className="mt-4 space-y-4">
        {tree.map((c) => (
          <li key={c.id} className="rounded-2xl border border-navy-100 bg-white p-4">
            <div className="flex flex-wrap items-start gap-2">
              <div className="flex-1"><OutlineRow kind="chapter" parentId={subjectId} id={c.id} name={c.name} order={c.order} label={`Chapter name`} /></div>
              <DeleteButton action={removeOutlineItem} id={c.id} fields={{ kind: "chapter" }} confirmText={`Delete chapter "${c.name}" and its ${c.topics.length} topic(s)?`} />
            </div>
            <details className="mt-3 rounded-xl bg-navy-50/60 p-3" open={c.topics.length > 0}>
              <summary className="min-h-11 cursor-pointer content-center text-sm font-semibold text-navy-900">Topics ({c.topics.length})</summary>
              <ul className="mt-2 space-y-2">
                {c.topics.map((t) => (
                  <li key={t.id} className="flex flex-wrap items-start gap-2">
                    <div className="flex-1"><OutlineRow kind="topic" parentId={c.id} id={t.id} name={t.name} order={t.order} label="Topic name" /></div>
                    <DeleteButton action={removeOutlineItem} id={t.id} fields={{ kind: "topic" }} confirmText={`Delete topic "${t.name}"?`} />
                  </li>
                ))}
                <li><OutlineRow kind="topic" parentId={c.id} label="New topic name" /></li>
              </ul>
            </details>
          </li>
        ))}
      </ol>
      <div className="mt-4 rounded-2xl border border-dashed border-navy-200 bg-white p-4">
        <h3 className="mb-2 text-sm font-semibold">Add a chapter</h3>
        <OutlineRow kind="chapter" parentId={subjectId} label="New chapter name" />
      </div>
    </section>
  );
}
```

`app/admin/subjects/page.tsx`: same layout as the exam-category list page. It has:
- `requireRole(["admin"], "/admin/subjects")`, `instant = false`, `PageHeader` (title "Subjects & chapters", description "Subjects, and the chapters and topics inside them.", button "New subject" to `/admin/subjects/new`), and `<Flash>`.
- A `Table` with caption "Subjects" and columns Name (a link to `/admin/subjects/<id>`), Exam categories (`examCategoryNames.join(", ")`, or "None" in `text-slate-500` when the list is empty), Chapters, and Courses.
```tsx
import Link from "next/link";
import { Plus } from "lucide-react";
import { Flash } from "@/components/admin/flash";
import { PageHeader } from "@/components/admin/page-header";
import { Table, Td, Th } from "@/components/admin/table";
import { ButtonLink } from "@/components/ui/button";
import { listSubjectsAdmin } from "@/lib/admin/catalog/subjects";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function SubjectsPage({ searchParams }: PageProps<"/admin/subjects">) {
  await requireRole(["admin"], "/admin/subjects");
  const rows = await listSubjectsAdmin();
  return (
    <>
      <PageHeader
        title="Subjects & chapters"
        description="Subjects, and the chapters and topics inside them."
        action={<ButtonLink href="/admin/subjects/new"><Plus className="h-4 w-4" aria-hidden /> New subject</ButtonLink>}
      />
      <Flash searchParams={searchParams} />
      <Table caption="Subjects" head={<><Th>Name</Th><Th>Exam categories</Th><Th>Chapters</Th><Th>Courses</Th></>}>
        {rows.map((r) => (
          <tr key={r.id}>
            <Td><Link href={`/admin/subjects/${r.id}`} className="font-semibold underline-offset-2 hover:underline">{r.name}</Link></Td>
            <Td>{r.examCategoryNames.length ? r.examCategoryNames.join(", ") : <span className="text-slate-500">None</span>}</Td>
            <Td>{r.chapterCount}</Td>
            <Td>{r.courseCount}</Td>
          </tr>
        ))}
      </Table>
    </>
  );
}
```

`app/admin/subjects/new/page.tsx`
```tsx
import { SubjectForm } from "@/components/admin/catalog/subject-form";
import { PageHeader } from "@/components/admin/page-header";
import { examCategoryOptions } from "@/lib/admin/catalog/exam-categories";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function NewSubjectPage() {
  await requireRole(["admin"], "/admin/subjects/new");
  return (
    <>
      <PageHeader title="New subject" description="Add chapters after creating it." />
      <SubjectForm categories={await examCategoryOptions()} />
    </>
  );
}
```

`app/admin/subjects/[id]/page.tsx`
```tsx
import { notFound } from "next/navigation";
import { removeSubject } from "../actions";
import { ChapterManager } from "@/components/admin/catalog/chapter-manager";
import { SubjectForm } from "@/components/admin/catalog/subject-form";
import { DeleteButton } from "@/components/admin/delete-button";
import { Flash } from "@/components/admin/flash";
import { PageHeader } from "@/components/admin/page-header";
import { listChapterTree } from "@/lib/admin/catalog/chapters";
import { examCategoryOptions } from "@/lib/admin/catalog/exam-categories";
import { getSubjectAdmin } from "@/lib/admin/catalog/subjects";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function EditSubjectPage({ params, searchParams }: PageProps<"/admin/subjects/[id]">) {
  const { id } = await params;
  await requireRole(["admin"], `/admin/subjects/${id}`);
  const subject = /^[a-f0-9]{24}$/.test(id) ? await getSubjectAdmin(id) : null;
  if (!subject) notFound();
  const [categories, tree] = await Promise.all([examCategoryOptions(), listChapterTree(id)]);
  return (
    <>
      <PageHeader title={subject.name} description={`Used by ${subject.courseCount} course${subject.courseCount === 1 ? "" : "s"}.`} />
      <Flash searchParams={searchParams} />
      <SubjectForm initial={subject} categories={categories} />
      <ChapterManager subjectId={id} tree={tree} />
      <div className="mt-10 border-t border-navy-100 pt-6">
        <DeleteButton action={removeSubject} id={id} label="Delete subject" confirmText={`Delete "${subject.name}" with all its chapters and topics? This cannot be undone.`} />
      </div>
    </>
  );
}
```

- [ ] **Step 7: Check in the browser, then commit**

In the browser:
1. Create the subject "Mathematics".
2. Add the chapters "Algebra" (order 1) and "Calculus" (order 2), and a topic "Limits" under Calculus. Each "Add" row should clear after success.
3. Rename a chapter.
4. Delete the topic.

Then `npm run lint && npm run typecheck`, and commit:
```bash
git add lib/db/models app/admin/subjects lib/admin/catalog/subjects.ts lib/admin/catalog/chapters.ts components/admin/catalog/subject-form.tsx components/admin/catalog/chapter-manager.tsx tests/integration/admin-subjects.test.ts
git commit -m "feat(admin): manage subjects, chapters and topics"
```

---

### Task 5: Faculty

**Files:**
- Create: `lib/admin/catalog/faculty.ts`, `app/admin/faculty/actions.ts`, `app/admin/faculty/page.tsx`, `app/admin/faculty/new/page.tsx`, `app/admin/faculty/[id]/page.tsx`, `components/admin/catalog/faculty-form.tsx`, `tests/integration/admin-faculty.test.ts`

**Interfaces:**
- Consumes: Task 1 helpers, `imageFromForm`/`deleteImageByUrl` (Task 2), `CACHE_TAGS.people`.
- Produces:
  - `facultySchema`, `type FacultyInput`
  - `type FacultyRow = { id; name; slug; photo: string | null; title; qualifications; university; background; specialisation; subjectsAtAimers: string[]; bio; experience; order; isPublished; courseCount }`
  - `listFacultyAdmin()`, `getFacultyAdmin(id)`
  - `createFaculty(input, photo, actor)`, `updateFaculty(id, input, photo, actor)`
  - `deleteFaculty(id, actor)`, which removes the person from courses and deletes their photo
  - `facultyOptions(): Promise<{ value; label }[]>`

- [ ] **Step 1: Write the failing integration test**

`tests/integration/admin-faculty.test.ts`
```ts
import mongoose from "mongoose";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { Course, ExamCategory, Faculty, MediaImage } from "@/lib/db/models";
import { FieldError } from "@/lib/admin/errors";
import { createFaculty, deleteFaculty, facultySchema, listFacultyAdmin, updateFaculty } from "@/lib/admin/catalog/faculty";
import { saveImage } from "@/lib/media/images";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const actor = { id: new mongoose.Types.ObjectId().toString(), role: "admin" as const };
const input = (over: Record<string, unknown> = {}) =>
  facultySchema.parse({ name: "Dr. Meera Kaur", slug: "", title: "Biology", subjectsAtAimers: "Botany, Zoology ,", order: "1", isPublished: "on", ...over });

describe("faculty service", () => {
  it("creates with a slug and split subjects, and rejects a duplicate slug", async () => {
    const id = await createFaculty(input(), null, actor);
    expect(await listFacultyAdmin()).toMatchObject([{ id, slug: "dr-meera-kaur", subjectsAtAimers: ["Botany", "Zoology"], photo: null }]);
    await expect(createFaculty(input(), null, actor)).rejects.toBeInstanceOf(FieldError);
  });

  it("stores the photo URL and updates fields", async () => {
    const id = await createFaculty(input(), "/media/aaaaaaaaaaaaaaaaaaaaaaaa", actor);
    await updateFaculty(id, input({ bio: "Teaches biology", slug: "dr-meera-kaur" }), null, actor);
    expect(await Faculty.findById(id).lean()).toMatchObject({ bio: "Teaches biology", photo: null });
  });

  it("deletes the person, removes them from courses and deletes their photo", async () => {
    const png = await sharp({ create: { width: 20, height: 20, channels: 3, background: "#fff" } }).png().toBuffer();
    const photo = await saveImage(new File([png], "p.png", { type: "image/png" }), { maxEdge: 800, actorId: null });
    const id = await createFaculty(input(), photo, actor);
    const cat = await ExamCategory.create({ name: "X", shortName: "X", slug: "x" });
    await Course.create({ title: "C", slug: "c", examCategory: cat._id, price: 1, faculty: [id] });
    await deleteFaculty(id, actor);
    expect(await Faculty.countDocuments()).toBe(0);
    expect((await Course.findOne().lean())!.faculty).toHaveLength(0);
    expect(await MediaImage.countDocuments()).toBe(0);
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run tests/integration/admin-faculty.test.ts`
Expected: FAIL with "Cannot find package '@/lib/admin/catalog/faculty'".

- [ ] **Step 3: Implement the service**

`lib/admin/catalog/faculty.ts`
```ts
import { z } from "zod";
import { writeAudit } from "@/lib/audit/write-audit";
import { connectDB } from "@/lib/db/connect";
import { Course, Faculty } from "@/lib/db/models";
import { deleteImageByUrl } from "@/lib/media/images";
import { slugify } from "@/lib/slug";
import type { Actor } from "../actor";
import { FieldError, NotFoundError, rethrowDuplicate } from "../errors";
import { checkbox, intField, optionalSlug, optionalText, requiredText } from "../form-data";

export const facultySchema = z.object({
  name: requiredText("Name", 120),
  slug: optionalSlug,
  title: optionalText(120),
  qualifications: optionalText(300),
  university: optionalText(200),
  background: optionalText(300),
  specialisation: optionalText(200),
  subjectsAtAimers: z.preprocess(
    (v) => (typeof v === "string" ? v.split(",").map((s) => s.trim()).filter(Boolean) : []),
    z.array(z.string().max(60)).max(12, "At most 12 subjects"),
  ),
  bio: optionalText(4000),
  experience: optionalText(300),
  order: intField("Order", 0, 9999, 0),
  isPublished: checkbox,
});
export type FacultyInput = z.infer<typeof facultySchema>;

export type FacultyRow = FacultyInput & { id: string; photo: string | null; courseCount: number };

const DUPLICATE = "Another faculty profile already uses this slug";

const audit = (actor: Actor, action: string, id: string, meta: Record<string, unknown> = {}) =>
  writeAudit({ actorId: actor.id, actorRole: actor.role, action: `faculty.${action}`, targetType: "faculty", targetId: id, meta });

function toDoc(input: FacultyInput, photo: string | null) {
  const slug = input.slug || slugify(input.name);
  if (!slug) throw new FieldError("slug", "Enter a slug using letters or numbers");
  return { ...input, slug, photo };
}

export async function listFacultyAdmin(): Promise<FacultyRow[]> {
  await connectDB();
  const [rows, counts] = await Promise.all([
    Faculty.find().sort({ order: 1, name: 1 }).lean(),
    Course.aggregate<{ _id: unknown; n: number }>([{ $unwind: "$faculty" }, { $group: { _id: "$faculty", n: { $sum: 1 } } }]),
  ]);
  const byId = new Map(counts.map((c) => [String(c._id), c.n]));
  return rows.map((f) => ({
    id: f._id.toString(),
    name: f.name,
    slug: f.slug,
    photo: f.photo ?? null,
    title: f.title ?? "",
    qualifications: f.qualifications ?? "",
    university: f.university ?? "",
    background: f.background ?? "",
    specialisation: f.specialisation ?? "",
    subjectsAtAimers: [...(f.subjectsAtAimers ?? [])],
    bio: f.bio ?? "",
    experience: f.experience ?? "",
    order: f.order ?? 0,
    isPublished: f.isPublished ?? true,
    courseCount: byId.get(f._id.toString()) ?? 0,
  }));
}

export async function getFacultyAdmin(id: string): Promise<FacultyRow | null> {
  return (await listFacultyAdmin()).find((f) => f.id === id) ?? null;
}

export async function facultyOptions(): Promise<{ value: string; label: string }[]> {
  return (await listFacultyAdmin()).map((f) => ({ value: f.id, label: f.isPublished ? f.name : `${f.name} (hidden)` }));
}

export async function createFaculty(input: FacultyInput, photo: string | null, actor: Actor): Promise<string> {
  await connectDB();
  try {
    const doc = await Faculty.create(toDoc(input, photo));
    await audit(actor, "created", doc._id.toString(), { name: input.name });
    return doc._id.toString();
  } catch (err) {
    rethrowDuplicate(err, "slug", DUPLICATE);
  }
}

export async function updateFaculty(id: string, input: FacultyInput, photo: string | null, actor: Actor): Promise<void> {
  await connectDB();
  try {
    const res = await Faculty.updateOne({ _id: id }, { $set: toDoc(input, photo) });
    if (res.matchedCount === 0) throw new NotFoundError("This faculty profile");
  } catch (err) {
    if (err instanceof NotFoundError) throw err;
    rethrowDuplicate(err, "slug", DUPLICATE);
  }
  await audit(actor, "updated", id, { name: input.name });
}

export async function deleteFaculty(id: string, actor: Actor): Promise<void> {
  await connectDB();
  const doc = await Faculty.findByIdAndDelete(id).lean();
  if (!doc) throw new NotFoundError("This faculty profile");
  await Course.updateMany({ faculty: id }, { $pull: { faculty: id } });
  await deleteImageByUrl(doc.photo);
  await audit(actor, "deleted", id, { name: doc.name });
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/integration/admin-faculty.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Actions, form and pages**

`app/admin/faculty/actions.ts`
```ts
"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { adminActor } from "@/lib/admin/actor";
import { createFaculty, deleteFaculty, facultySchema, getFacultyAdmin, updateFaculty } from "@/lib/admin/catalog/faculty";
import { formValues, invalid, toFormError, type AdminFormState } from "@/lib/admin/form-data";
import { CACHE_TAGS } from "@/lib/content/cache-tags";
import { deleteImageByUrl, ImageError, imageFromForm } from "@/lib/media/images";

export async function saveFaculty(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const parsed = facultySchema.safeParse(formValues(fd));
  if (!parsed.success) return invalid(parsed.error);
  const id = String(fd.get("id") ?? "");
  const current = id ? ((await getFacultyAdmin(id))?.photo ?? null) : null;

  let image;
  try {
    image = await imageFromForm(fd, "photo", current, { maxEdge: 800, actorId: actor.id });
  } catch (err) {
    if (err instanceof ImageError) return { error: "Please correct the highlighted fields.", fieldErrors: { photo: err.message } };
    throw err;
  }

  try {
    if (id) await updateFaculty(id, parsed.data, image.url, actor);
    else await createFaculty(parsed.data, image.url, actor);
  } catch (err) {
    await deleteImageByUrl(image.uploaded);
    return toFormError(err);
  }
  await deleteImageByUrl(image.replaced);
  updateTag(CACHE_TAGS.people);
  redirect(`/admin/faculty?done=${id ? "saved" : "created"}`);
}

export async function removeFaculty(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  try {
    await deleteFaculty(String(fd.get("id")), actor);
  } catch (err) {
    return toFormError(err);
  }
  updateTag(CACHE_TAGS.people);
  redirect("/admin/faculty?done=deleted");
}
```

`components/admin/catalog/faculty-form.tsx`
```tsx
"use client";

import { saveFaculty } from "@/app/admin/faculty/actions";
import { CheckboxField, NumberField, TextArea, TextField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { ImageField } from "@/components/admin/image-field";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import type { FacultyRow } from "@/lib/admin/catalog/faculty";

export function FacultyForm({ initial }: { initial?: FacultyRow }) {
  const { state, pending, fe, formProps } = useAdminAction(saveFaculty);
  return (
    <form {...formProps} className="grid max-w-3xl gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:grid-cols-2 sm:p-6">
      <div className="sm:col-span-2"><FormAlert state={state} /></div>
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <ImageField name="photo" label="Photo" current={initial?.photo ?? null} error={fe.photo} hint="Square photos look best. JPG, PNG or WebP, up to 4 MB." />
      <div className="hidden sm:block" />
      <TextField name="name" label="Full name" defaultValue={initial?.name} required error={fe.name} />
      <TextField name="slug" label="Web address (slug)" defaultValue={initial?.slug} error={fe.slug} hint="Leave blank to make one from the name." />
      <TextField name="title" label="Title" defaultValue={initial?.title} error={fe.title} hint="e.g. Senior Biology Faculty" />
      <TextField name="qualifications" label="Qualifications" defaultValue={initial?.qualifications} error={fe.qualifications} />
      <TextField name="university" label="University" defaultValue={initial?.university} error={fe.university} />
      <TextField name="specialisation" label="Specialisation" defaultValue={initial?.specialisation} error={fe.specialisation} />
      <TextField name="experience" label="Experience" defaultValue={initial?.experience} error={fe.experience} hint="e.g. 8 years" />
      <TextField name="subjectsAtAimers" label="Subjects at Aimers" defaultValue={initial?.subjectsAtAimers.join(", ")} error={fe.subjectsAtAimers} hint="Separate with commas." />
      <TextArea className="sm:col-span-2" name="background" label="Background" defaultValue={initial?.background} rows={2} error={fe.background} />
      <TextArea className="sm:col-span-2" name="bio" label="Biography" defaultValue={initial?.bio} rows={6} error={fe.bio} />
      <NumberField name="order" label="Display order" defaultValue={initial?.order ?? 0} min={0} max={9999} error={fe.order} />
      <CheckboxField name="isPublished" label="Published (visible on the website)" defaultChecked={initial?.isPublished ?? true} />
      <div className="sm:col-span-2"><SubmitButton pending={pending}>{initial ? "Save changes" : "Create profile"}</SubmitButton></div>
    </form>
  );
}
```

`app/admin/faculty/page.tsx`
```tsx
import Link from "next/link";
import { Plus } from "lucide-react";
import { Flash } from "@/components/admin/flash";
import { PageHeader } from "@/components/admin/page-header";
import { StatusPill, Table, Td, Th } from "@/components/admin/table";
import { Avatar } from "@/components/ui/avatar";
import { ButtonLink } from "@/components/ui/button";
import { listFacultyAdmin } from "@/lib/admin/catalog/faculty";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function FacultyAdminPage({ searchParams }: PageProps<"/admin/faculty">) {
  await requireRole(["admin"], "/admin/faculty");
  const rows = await listFacultyAdmin();
  return (
    <>
      <PageHeader
        title="Faculty"
        description="Profiles shown on the About page, course pages and faculty pages."
        action={<ButtonLink href="/admin/faculty/new"><Plus className="h-4 w-4" aria-hidden /> New profile</ButtonLink>}
      />
      <Flash searchParams={searchParams} />
      <Table caption="Faculty" head={<><Th>Name</Th><Th>Title</Th><Th>Courses</Th><Th>Order</Th><Th>Status</Th></>}>
        {rows.map((f) => (
          <tr key={f.id}>
            <Td>
              <span className="flex items-center gap-3">
                <Avatar name={f.name} photo={f.photo} size={40} />
                <Link href={`/admin/faculty/${f.id}`} className="font-semibold underline-offset-2 hover:underline">{f.name}</Link>
              </span>
            </Td>
            <Td className="text-slate-600">{f.title}</Td>
            <Td>{f.courseCount}</Td>
            <Td>{f.order}</Td>
            <Td><StatusPill on={f.isPublished} /></Td>
          </tr>
        ))}
      </Table>
    </>
  );
}
```

`app/admin/faculty/new/page.tsx`
```tsx
import { FacultyForm } from "@/components/admin/catalog/faculty-form";
import { PageHeader } from "@/components/admin/page-header";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function NewFacultyPage() {
  await requireRole(["admin"], "/admin/faculty/new");
  return (
    <>
      <PageHeader title="New faculty profile" />
      <FacultyForm />
    </>
  );
}
```

`app/admin/faculty/[id]/page.tsx`
```tsx
import { notFound } from "next/navigation";
import { removeFaculty } from "../actions";
import { FacultyForm } from "@/components/admin/catalog/faculty-form";
import { DeleteButton } from "@/components/admin/delete-button";
import { PageHeader } from "@/components/admin/page-header";
import { getFacultyAdmin } from "@/lib/admin/catalog/faculty";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function EditFacultyPage({ params }: PageProps<"/admin/faculty/[id]">) {
  const { id } = await params;
  await requireRole(["admin"], `/admin/faculty/${id}`);
  const f = /^[a-f0-9]{24}$/.test(id) ? await getFacultyAdmin(id) : null;
  if (!f) notFound();
  return (
    <>
      <PageHeader title={f.name} description={`Teaches on ${f.courseCount} course${f.courseCount === 1 ? "" : "s"}.`} />
      <FacultyForm initial={f} />
      <div className="mt-6">
        <DeleteButton action={removeFaculty} id={f.id} label="Delete profile" confirmText={`Delete "${f.name}"? They will be removed from every course.`} />
      </div>
    </>
  );
}
```

- [ ] **Step 6: Check in the browser, then commit**

In the browser:
1. Upload a photo for the seeded faculty profile and save.
2. The admin list and `/about#faculty` should show the photo.
3. Untick "Published". The profile should disappear from `/about`.

Then `npm run lint && npm run typecheck`, and commit:
```bash
git add lib/admin/catalog/faculty.ts app/admin/faculty components/admin/catalog/faculty-form.tsx tests/integration/admin-faculty.test.ts
git commit -m "feat(admin): manage faculty profiles with photo upload"
```

---

### Task 6: Courses

**Files:**
- Create: `lib/admin/catalog/syllabus.ts`, `lib/admin/catalog/courses.ts`, `app/admin/courses/actions.ts`, `app/admin/courses/page.tsx`, `app/admin/courses/new/page.tsx`, `app/admin/courses/[id]/page.tsx`, `components/admin/catalog/course-form.tsx`, `tests/unit/syllabus.test.ts`, `tests/integration/admin-courses.test.ts`
- Modify: `components/features/public/course-card.tsx` (show the thumbnail when set)

**Interfaces:**
- Consumes: `examCategoryOptions`, `subjectOptions`, `facultyOptions`, the image store, Task 1 helpers.
- Produces:
  - `parseSyllabus(text): { sections: SyllabusSection[]; error?: string }`, `formatSyllabus(sections): string`
  - `courseSchema`, `type CourseInput`
  - `type CourseRow = { id; title; slug; examCategoryId; examCategoryName; description; highlights: string[]; syllabus: SyllabusSection[]; subjectIds: string[]; facultyIds: string[]; thumbnail: string | null; price; mrp: number | null; validityDays; durationText; order; isPublished; isFree; batchCount }`
  - `listCoursesAdmin()`, `getCourseAdmin(id)`
  - `createCourse(input, thumbnail, actor): Promise<string>`, `updateCourse(id, input, thumbnail, actor)`
  - `deleteCourse(id, actor)`. It is blocked while the course has batches, and it deletes the thumbnail.

- [ ] **Step 1: Write the failing tests**

`tests/unit/syllabus.test.ts`
```ts
import { describe, expect, it } from "vitest";
import { formatSyllabus, parseSyllabus } from "@/lib/admin/catalog/syllabus";

describe("syllabus text format", () => {
  it("parses '# Section' headings with item lines", () => {
    const text = "# Biology\n- Cell structure\nGenetics\n\n# Chemistry\n* Mole concept\n";
    expect(parseSyllabus(text)).toEqual({
      sections: [
        { title: "Biology", items: ["Cell structure", "Genetics"] },
        { title: "Chemistry", items: ["Mole concept"] },
      ],
    });
  });

  it("explains items before any heading", () => {
    expect(parseSyllabus("Cell structure").error).toMatch(/Start with a heading/);
  });

  it("round-trips", () => {
    const sections = [{ title: "Physics", items: ["Motion", "Work"] }];
    expect(parseSyllabus(formatSyllabus(sections)).sections).toEqual(sections);
    expect(parseSyllabus("   ").sections).toEqual([]);
  });
});
```

`tests/integration/admin-courses.test.ts`
```ts
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { Batch, Course, ExamCategory } from "@/lib/db/models";
import { AdminRuleError, FieldError } from "@/lib/admin/errors";
import { courseSchema, createCourse, deleteCourse, getCourseAdmin, listCoursesAdmin, updateCourse } from "@/lib/admin/catalog/courses";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const actor = { id: new mongoose.Types.ObjectId().toString(), role: "admin" as const };

async function base(over: Record<string, unknown> = {}) {
  const cat = await ExamCategory.findOne().lean() ?? (await ExamCategory.create({ name: "PAU CET", shortName: "PAU CET", slug: "pau-cet" })).toObject();
  return courseSchema.parse({
    title: "PAU CET Crash Course", slug: "", examCategory: cat._id.toString(), description: "Fast revision",
    highlights: "Live classes\n\nMock tests", syllabus: "# Biology\n- Cells", subjects: [], faculty: [],
    price: "4999", mrp: "6999", validityDays: "", durationText: "3 months", order: "1", isPublished: "on", ...over,
  });
}

describe("course service", () => {
  it("validates price rules", async () => {
    const cat = await ExamCategory.create({ name: "X", shortName: "X", slug: "x" });
    const r = courseSchema.safeParse({ title: "T", examCategory: cat._id.toString(), price: "500", mrp: "400", subjects: [], faculty: [] });
    expect(r.success).toBe(false);
    expect(courseSchema.parse({ title: "T", examCategory: cat._id.toString(), price: "", isFree: "on", subjects: [], faculty: [] })).toMatchObject({ price: 0, isFree: true, validityDays: 365 });
    expect(courseSchema.safeParse({ title: "T", examCategory: cat._id.toString(), price: "100", syllabus: "orphan item", subjects: [], faculty: [] }).success).toBe(false);
  });

  it("creates, lists and updates", async () => {
    const id = await createCourse(await base(), "/media/aaaaaaaaaaaaaaaaaaaaaaaa", actor);
    const row = await getCourseAdmin(id);
    expect(row).toMatchObject({
      slug: "pau-cet-crash-course", highlights: ["Live classes", "Mock tests"], syllabus: [{ title: "Biology", items: ["Cells"] }],
      price: 4999, mrp: 6999, validityDays: 365, thumbnail: "/media/aaaaaaaaaaaaaaaaaaaaaaaa", examCategoryName: "PAU CET", batchCount: 0,
    });
    await updateCourse(id, await base({ title: "New title", slug: "pau-cet-crash-course", isPublished: undefined }), null, actor);
    expect(await Course.findById(id).lean()).toMatchObject({ title: "New title", isPublished: false, thumbnail: null });
    await expect(createCourse(await base({ slug: "pau-cet-crash-course" }), null, actor)).rejects.toBeInstanceOf(FieldError);
    expect(await listCoursesAdmin()).toHaveLength(1);
  });

  it("refuses to delete a course with batches", async () => {
    const id = await createCourse(await base(), null, actor);
    await Batch.create({ course: id, name: "Morning", startDate: new Date() });
    await expect(deleteCourse(id, actor)).rejects.toBeInstanceOf(AdminRuleError);
    await Batch.deleteMany({});
    await deleteCourse(id, actor);
    expect(await Course.countDocuments()).toBe(0);
  });
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run tests/unit/syllabus.test.ts tests/integration/admin-courses.test.ts`
Expected: FAIL with "Cannot find package '@/lib/admin/catalog/syllabus'".

- [ ] **Step 3: Implement syllabus helpers and the course service**

`lib/admin/catalog/syllabus.ts`
```ts
import type { SyllabusSection } from "@/lib/content/types";

/**
 * The admin edits the syllabus as plain text:
 *   # Section title
 *   - item (the "- " or "* " is optional)
 */
export function parseSyllabus(text: string): { sections: SyllabusSection[]; error?: string } {
  const sections: SyllabusSection[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("#")) {
      const title = line.replace(/^#+\s*/, "");
      if (title) sections.push({ title, items: [] });
      continue;
    }
    const item = line.replace(/^[-*•]\s*/, "");
    if (sections.length === 0) return { sections: [], error: 'Start with a heading line such as "# Biology", then list topics below it.' };
    sections[sections.length - 1].items.push(item);
  }
  return { sections };
}

export function formatSyllabus(sections: SyllabusSection[]): string {
  return sections.map((s) => [`# ${s.title}`, ...s.items.map((i) => `- ${i}`)].join("\n")).join("\n\n");
}
```

`lib/admin/catalog/courses.ts`
```ts
import { z } from "zod";
import { writeAudit } from "@/lib/audit/write-audit";
import { connectDB } from "@/lib/db/connect";
import { Batch, Course, ExamCategory } from "@/lib/db/models";
import type { SyllabusSection } from "@/lib/content/types";
import { deleteImageByUrl } from "@/lib/media/images";
import { slugify } from "@/lib/slug";
import type { Actor } from "../actor";
import { AdminRuleError, FieldError, NotFoundError, rethrowDuplicate } from "../errors";
import { checkbox, intField, linesToList, objectId, objectIdList, optionalInt, optionalSlug, optionalText, requiredText } from "../form-data";
import { parseSyllabus } from "./syllabus";

export const courseSchema = z
  .object({
    title: requiredText("Title", 160),
    slug: optionalSlug,
    examCategory: objectId,
    description: optionalText(2000),
    highlights: z.preprocess((v) => linesToList(typeof v === "string" ? v : ""), z.array(z.string().max(160)).max(12, "At most 12 highlights")),
    syllabus: z.preprocess((v) => (typeof v === "string" ? v : ""), z.string().max(20000)),
    subjects: objectIdList,
    faculty: objectIdList,
    isFree: checkbox,
    price: intField("Price", 0, 1_000_000, 0),
    mrp: optionalInt("MRP", 0, 1_000_000),
    validityDays: intField("Validity", 1, 3650, 365),
    durationText: optionalText(80),
    order: intField("Order", 0, 9999, 0),
    isPublished: checkbox,
  })
  .superRefine((v, ctx) => {
    const parsed = parseSyllabus(v.syllabus);
    if (parsed.error) ctx.addIssue({ code: "custom", path: ["syllabus"], message: parsed.error });
    if (!v.isFree && v.price < 1) ctx.addIssue({ code: "custom", path: ["price"], message: "Enter a price, or tick Free course" });
    if (v.mrp !== null && v.mrp < v.price) ctx.addIssue({ code: "custom", path: ["mrp"], message: "MRP must be at least the price" });
  })
  .transform((v) => ({ ...v, price: v.isFree ? 0 : v.price, mrp: v.isFree ? null : v.mrp, syllabus: parseSyllabus(v.syllabus).sections }));
export type CourseInput = z.infer<typeof courseSchema>;

export type CourseRow = {
  id: string; title: string; slug: string; examCategoryId: string; examCategoryName: string; description: string;
  highlights: string[]; syllabus: SyllabusSection[]; subjectIds: string[]; facultyIds: string[]; thumbnail: string | null;
  price: number; mrp: number | null; validityDays: number; durationText: string; order: number; isPublished: boolean; isFree: boolean; batchCount: number;
};

const DUPLICATE = "Another course already uses this slug";

const audit = (actor: Actor, action: string, id: string, meta: Record<string, unknown> = {}) =>
  writeAudit({ actorId: actor.id, actorRole: actor.role, action: `course.${action}`, targetType: "course", targetId: id, meta });

async function toDoc(input: CourseInput, thumbnail: string | null) {
  const slug = input.slug || slugify(input.title);
  if (!slug) throw new FieldError("slug", "Enter a slug using letters or numbers");
  if (!(await ExamCategory.exists({ _id: input.examCategory }))) throw new FieldError("examCategory", "Choose an exam category");
  return { ...input, slug, thumbnail };
}

export async function listCoursesAdmin(): Promise<CourseRow[]> {
  await connectDB();
  const [courses, cats, batches] = await Promise.all([
    Course.find().sort({ order: 1, title: 1 }).lean(),
    ExamCategory.find({}, { name: 1, order: 1 }).lean(),
    Batch.aggregate<{ _id: unknown; n: number }>([{ $group: { _id: "$course", n: { $sum: 1 } } }]),
  ]);
  const catName = new Map(cats.map((c) => [c._id.toString(), c.name]));
  const batchCount = new Map(batches.map((b) => [String(b._id), b.n]));
  return courses.map((c) => ({
    id: c._id.toString(),
    title: c.title,
    slug: c.slug,
    examCategoryId: c.examCategory.toString(),
    examCategoryName: catName.get(c.examCategory.toString()) ?? "—",
    description: c.description ?? "",
    highlights: [...(c.highlights ?? [])],
    syllabus: (c.syllabus ?? []).map((s) => ({ title: s.title, items: [...(s.items ?? [])] })),
    subjectIds: (c.subjects ?? []).map(String),
    facultyIds: (c.faculty ?? []).map(String),
    thumbnail: c.thumbnail ?? null,
    price: c.price,
    mrp: c.mrp ?? null,
    validityDays: c.validityDays ?? 365,
    durationText: c.durationText ?? "",
    order: c.order ?? 0,
    isPublished: c.isPublished ?? true,
    isFree: c.isFree ?? false,
    batchCount: batchCount.get(c._id.toString()) ?? 0,
  }));
}

export async function getCourseAdmin(id: string): Promise<CourseRow | null> {
  return (await listCoursesAdmin()).find((c) => c.id === id) ?? null;
}

export async function createCourse(input: CourseInput, thumbnail: string | null, actor: Actor): Promise<string> {
  await connectDB();
  const doc = await toDoc(input, thumbnail);
  try {
    const created = await Course.create(doc);
    await audit(actor, "created", created._id.toString(), { title: input.title, price: doc.price });
    return created._id.toString();
  } catch (err) {
    rethrowDuplicate(err, "slug", DUPLICATE);
  }
}

export async function updateCourse(id: string, input: CourseInput, thumbnail: string | null, actor: Actor): Promise<void> {
  await connectDB();
  const doc = await toDoc(input, thumbnail);
  try {
    const before = await Course.findByIdAndUpdate(id, { $set: doc }, { projection: { price: 1, isPublished: 1 } }).lean();
    if (!before) throw new NotFoundError("This course");
    await audit(actor, "updated", id, { title: input.title, price: { from: before.price, to: doc.price }, isPublished: { from: before.isPublished, to: doc.isPublished } });
  } catch (err) {
    if (err instanceof NotFoundError) throw err;
    rethrowDuplicate(err, "slug", DUPLICATE);
  }
}

/** Step 4 must also refuse when enrolments or payments exist. */
export async function deleteCourse(id: string, actor: Actor): Promise<void> {
  await connectDB();
  const batches = await Batch.countDocuments({ course: id });
  if (batches > 0) throw new AdminRuleError(`This course has ${batches} batch${batches === 1 ? "" : "es"}. Delete them first, or untick "Published" to hide the course.`);
  const doc = await Course.findByIdAndDelete(id).lean();
  if (!doc) throw new NotFoundError("This course");
  await deleteImageByUrl(doc.thumbnail);
  await audit(actor, "deleted", id, { title: doc.title });
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run tests/unit/syllabus.test.ts tests/integration/admin-courses.test.ts`
Expected: PASS (6 tests).

- [ ] **Step 5: Actions, form and pages**

`app/admin/courses/actions.ts`
```ts
"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { adminActor } from "@/lib/admin/actor";
import { courseSchema, createCourse, deleteCourse, getCourseAdmin, updateCourse } from "@/lib/admin/catalog/courses";
import { formValues, invalid, toFormError, type AdminFormState } from "@/lib/admin/form-data";
import { CACHE_TAGS } from "@/lib/content/cache-tags";
import { deleteImageByUrl, ImageError, imageFromForm } from "@/lib/media/images";

export async function saveCourse(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const parsed = courseSchema.safeParse(formValues(fd, ["subjects", "faculty"]));
  if (!parsed.success) return invalid(parsed.error);
  const id = String(fd.get("id") ?? "");
  const current = id ? ((await getCourseAdmin(id))?.thumbnail ?? null) : null;

  let image;
  try {
    image = await imageFromForm(fd, "thumbnail", current, { maxEdge: 1600, actorId: actor.id });
  } catch (err) {
    if (err instanceof ImageError) return { error: "Please correct the highlighted fields.", fieldErrors: { thumbnail: err.message } };
    throw err;
  }

  let newId = id;
  try {
    if (id) await updateCourse(id, parsed.data, image.url, actor);
    else newId = await createCourse(parsed.data, image.url, actor);
  } catch (err) {
    await deleteImageByUrl(image.uploaded);
    return toFormError(err);
  }
  await deleteImageByUrl(image.replaced);
  updateTag(CACHE_TAGS.catalog);
  if (id) {
    refresh();
    return { ok: true, at: Date.now(), message: "Saved. The website now shows these changes." };
  }
  redirect(`/admin/courses/${newId}?done=created`);
}

export async function removeCourse(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  try {
    await deleteCourse(String(fd.get("id")), actor);
  } catch (err) {
    return toFormError(err);
  }
  updateTag(CACHE_TAGS.catalog);
  redirect("/admin/courses?done=deleted");
}
```

`components/admin/catalog/course-form.tsx`
```tsx
"use client";

import { saveCourse } from "@/app/admin/courses/actions";
import { CheckboxField, CheckboxGroup, NumberField, SelectField, TextArea, TextField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { ImageField } from "@/components/admin/image-field";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import type { CourseRow } from "@/lib/admin/catalog/courses";
import { formatSyllabus } from "@/lib/admin/catalog/syllabus";

type Opt = { value: string; label: string };

export function CourseForm({ initial, categories, subjects, faculty }: { initial?: CourseRow; categories: Opt[]; subjects: Opt[]; faculty: Opt[] }) {
  const { state, pending, fe, formProps } = useAdminAction(saveCourse);
  return (
    <form {...formProps} className="grid gap-6">
      <FormAlert state={state} />
      {initial && <input type="hidden" name="id" value={initial.id} />}

      <fieldset className="grid gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:grid-cols-2 sm:p-6">
        <legend className="px-1 text-base font-bold">Basics</legend>
        <TextField className="sm:col-span-2" name="title" label="Course title" defaultValue={initial?.title} required error={fe.title} />
        <TextField name="slug" label="Web address (slug)" defaultValue={initial?.slug} error={fe.slug} hint="Leave blank to make one from the title. Changing it breaks old links." />
        <SelectField name="examCategory" label="Exam category" options={categories} defaultValue={initial?.examCategoryId} required error={fe.examCategory} />
        <TextArea className="sm:col-span-2" name="description" label="Short description" defaultValue={initial?.description} rows={3} error={fe.description} hint="Shown on course cards and at the top of the course page." />
        <div className="sm:col-span-2">
          <ImageField name="thumbnail" label="Cover image (optional)" current={initial?.thumbnail ?? null} error={fe.thumbnail} hint="Wide images (16:9) work best. Without one, the card uses the designed navy cover." />
        </div>
      </fieldset>

      <fieldset className="grid gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:grid-cols-3 sm:p-6">
        <legend className="px-1 text-base font-bold">Price and validity</legend>
        <NumberField name="price" label="Price (₹)" defaultValue={initial?.price} min={0} error={fe.price} />
        <NumberField name="mrp" label="MRP (₹, optional)" defaultValue={initial?.mrp} min={0} error={fe.mrp} hint="Shown struck through when higher than the price." />
        <NumberField name="validityDays" label="Validity (days)" defaultValue={initial?.validityDays ?? 365} min={1} max={3650} error={fe.validityDays} />
        <TextField name="durationText" label="Duration" defaultValue={initial?.durationText} error={fe.durationText} hint="e.g. 6 months" />
        <NumberField name="order" label="Display order" defaultValue={initial?.order ?? 0} min={0} max={9999} error={fe.order} />
        <div className="grid content-end">
          <CheckboxField name="isFree" label="Free course" defaultChecked={initial?.isFree} />
        </div>
      </fieldset>

      <fieldset className="grid gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:p-6">
        <legend className="px-1 text-base font-bold">Content</legend>
        <TextArea name="highlights" label="Highlights" defaultValue={initial?.highlights.join("\n")} rows={5} error={fe.highlights} hint="One per line, up to 12." />
        <TextArea
          name="syllabus"
          label="Syllabus"
          defaultValue={initial ? formatSyllabus(initial.syllabus) : ""}
          rows={10}
          error={fe.syllabus}
          hint='Start each section with "# Title", then one topic per line.'
          placeholder={"# Biology\n- Cell structure\n- Genetics\n\n# Chemistry\n- Mole concept"}
        />
        <CheckboxGroup name="subjects" legend="Subjects" options={subjects} defaultValues={initial?.subjectIds} error={fe.subjects} />
        <CheckboxGroup name="faculty" legend="Faculty" options={faculty} defaultValues={initial?.facultyIds} error={fe.faculty} />
      </fieldset>

      <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-navy-100 bg-white p-5">
        <CheckboxField name="isPublished" label="Published (visible on the website)" defaultChecked={initial?.isPublished ?? false} />
        <div className="ml-auto"><SubmitButton pending={pending}>{initial ? "Save course" : "Create course"}</SubmitButton></div>
      </div>
    </form>
  );
}
```
New courses start unpublished (`defaultChecked={initial?.isPublished ?? false}`), so a half-finished course never appears on the website by accident.

`app/admin/courses/page.tsx`
```tsx
import Link from "next/link";
import { Plus } from "lucide-react";
import { Flash } from "@/components/admin/flash";
import { PageHeader } from "@/components/admin/page-header";
import { StatusPill, Table, Td, Th } from "@/components/admin/table";
import { ButtonLink } from "@/components/ui/button";
import { listCoursesAdmin } from "@/lib/admin/catalog/courses";
import { requireRole } from "@/lib/auth/session";
import { formatINR } from "@/lib/format";

export const instant = false;

export default async function CoursesAdminPage({ searchParams }: PageProps<"/admin/courses">) {
  await requireRole(["admin"], "/admin/courses");
  const rows = await listCoursesAdmin();
  return (
    <>
      <PageHeader
        title="Courses & batches"
        description="Each course has one price; students choose an open batch when they buy."
        action={<ButtonLink href="/admin/courses/new"><Plus className="h-4 w-4" aria-hidden /> New course</ButtonLink>}
      />
      <Flash searchParams={searchParams} />
      <Table caption="Courses" head={<><Th>Course</Th><Th>Exam</Th><Th>Price</Th><Th>Batches</Th><Th>Status</Th></>}>
        {rows.map((c) => (
          <tr key={c.id}>
            <Td><Link href={`/admin/courses/${c.id}`} className="font-semibold underline-offset-2 hover:underline">{c.title}</Link></Td>
            <Td className="text-slate-600">{c.examCategoryName}</Td>
            <Td>{c.isFree ? "Free" : formatINR(c.price)}</Td>
            <Td>{c.batchCount}</Td>
            <Td><StatusPill on={c.isPublished} /></Td>
          </tr>
        ))}
      </Table>
    </>
  );
}
```

`app/admin/courses/new/page.tsx`
```tsx
import { CourseForm } from "@/components/admin/catalog/course-form";
import { PageHeader } from "@/components/admin/page-header";
import { examCategoryOptions } from "@/lib/admin/catalog/exam-categories";
import { facultyOptions } from "@/lib/admin/catalog/faculty";
import { subjectOptions } from "@/lib/admin/catalog/subjects";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function NewCoursePage() {
  await requireRole(["admin"], "/admin/courses/new");
  const [categories, subjects, faculty] = await Promise.all([examCategoryOptions(), subjectOptions(), facultyOptions()]);
  return (
    <>
      <PageHeader title="New course" description="It stays hidden until you tick Published. Add batches after creating it." />
      <CourseForm categories={categories} subjects={subjects} faculty={faculty} />
    </>
  );
}
```

`app/admin/courses/[id]/page.tsx` (Task 7 adds the batches section to this page):
```tsx
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { removeCourse } from "../actions";
import { CourseForm } from "@/components/admin/catalog/course-form";
import { DeleteButton } from "@/components/admin/delete-button";
import { Flash } from "@/components/admin/flash";
import { PageHeader } from "@/components/admin/page-header";
import { getCourseAdmin } from "@/lib/admin/catalog/courses";
import { examCategoryOptions } from "@/lib/admin/catalog/exam-categories";
import { facultyOptions } from "@/lib/admin/catalog/faculty";
import { subjectOptions } from "@/lib/admin/catalog/subjects";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function EditCoursePage({ params, searchParams }: PageProps<"/admin/courses/[id]">) {
  const { id } = await params;
  await requireRole(["admin"], `/admin/courses/${id}`);
  const course = /^[a-f0-9]{24}$/.test(id) ? await getCourseAdmin(id) : null;
  if (!course) notFound();
  const [categories, subjects, faculty] = await Promise.all([examCategoryOptions(), subjectOptions(), facultyOptions()]);
  return (
    <>
      <PageHeader
        title={course.title}
        description={course.isPublished ? "Published on the website." : "Hidden from the website."}
        action={course.isPublished ? (
          <Link href={`/courses/${course.slug}`} target="_blank" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-gold-700 underline-offset-2 hover:underline">
            View on website <ExternalLink className="h-4 w-4" aria-hidden />
          </Link>
        ) : undefined}
      />
      <Flash searchParams={searchParams} />
      <CourseForm initial={course} categories={categories} subjects={subjects} faculty={faculty} />
      {/* Task 7: <BatchManager … /> goes here */}
      <div className="mt-10 border-t border-navy-100 pt-6">
        <DeleteButton action={removeCourse} id={course.id} label="Delete course" confirmText={`Delete "${course.title}"? This cannot be undone.`} />
      </div>
    </>
  );
}
```

- [ ] **Step 6: Show the thumbnail on the public course card**

In `components/features/public/course-card.tsx`, add `import Image from "next/image";`. Replace the `aria-hidden` cover `div` so that, when `course.thumbnail` is set, the image fills the same `h-32` box behind a dark gradient. The category text stays readable and the layout is unchanged:
```tsx
<div aria-hidden className="hero-backdrop relative flex h-32 items-center justify-between overflow-hidden px-5">
  {course.thumbnail && (
    <>
      <Image src={course.thumbnail} alt="" fill sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" className="object-cover" />
      <span className="absolute inset-0 bg-gradient-to-r from-navy-950/85 via-navy-950/50 to-transparent" />
    </>
  )}
  <span className="relative min-w-0">…unchanged category text…</span>
  <span className="relative flex h-14 w-14 …unchanged icon badge classes…">…</span>
</div>
```
(Only the two `relative` classes and the conditional block are new.)

- [ ] **Step 7: Check in the browser, then commit**

In the browser:
1. Create a course. It should start hidden.
2. Tick Published and save. "View on website" should open the course page with the new title and price.
3. Upload a cover image. The card on `/courses` should show it.
4. Enter MRP below the price. The form should show the error and keep what you typed.

Then `npm run lint && npm run typecheck`, and commit:
```bash
git add lib/admin/catalog/syllabus.ts lib/admin/catalog/courses.ts app/admin/courses components/admin/catalog/course-form.tsx components/features/public/course-card.tsx tests/unit/syllabus.test.ts tests/integration/admin-courses.test.ts
git commit -m "feat(admin): manage courses with prices, syllabus and cover image"
```

---

### Task 7: Batches

**Files:**
- Create: `lib/admin/catalog/batches.ts`, `components/admin/catalog/batch-manager.tsx`, `tests/integration/admin-batches.test.ts`
- Modify: `lib/db/models/batch.ts` (add `capacity`), `app/admin/courses/actions.ts` (batch actions), `app/admin/courses/[id]/page.tsx` (render `BatchManager`)

**Interfaces:**
- Consumes: `istDate`, `toDateInput` (Task 1), Task 1 helpers.
- Produces:
  - `batchSchema` (`{ name, startDate: "YYYY-MM-DD", endDate: "" | "YYYY-MM-DD", isOpenForEnrolment, capacity: number | null }`)
  - `type BatchRow = { id; name; startDate: string; endDate: string; isOpenForEnrolment: boolean; capacity: number | null }`. The dates are `YYYY-MM-DD` strings in India time.
  - `listBatchesAdmin(courseId)`, `createBatch(courseId, input, actor)`, `updateBatch(id, input, actor)`, `deleteBatch(id, actor)`

- [ ] **Step 1: Write the failing integration test**

`tests/integration/admin-batches.test.ts`
```ts
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { Batch, Course, ExamCategory } from "@/lib/db/models";
import { NotFoundError } from "@/lib/admin/errors";
import { batchSchema, createBatch, deleteBatch, listBatchesAdmin, updateBatch } from "@/lib/admin/catalog/batches";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const actor = { id: new mongoose.Types.ObjectId().toString(), role: "admin" as const };

describe("batch service", () => {
  it("validates dates", () => {
    expect(batchSchema.safeParse({ name: "A", startDate: "2027-02-01", endDate: "2027-01-01" }).success).toBe(false);
    expect(batchSchema.safeParse({ name: "A", startDate: "" }).success).toBe(false);
    expect(batchSchema.parse({ name: "A", startDate: "2027-02-01", endDate: "", isOpenForEnrolment: "on", capacity: "" })).toEqual({
      name: "A", startDate: "2027-02-01", endDate: "", isOpenForEnrolment: true, capacity: null,
    });
  });

  it("creates, lists in start order, updates and deletes", async () => {
    const cat = await ExamCategory.create({ name: "X", shortName: "X", slug: "x" });
    const course = await Course.create({ title: "C", slug: "c", examCategory: cat._id, price: 1 });
    const cid = course._id.toString();
    const late = await createBatch(cid, batchSchema.parse({ name: "Evening", startDate: "2027-03-01", isOpenForEnrolment: "on" }), actor);
    await createBatch(cid, batchSchema.parse({ name: "Morning", startDate: "2027-01-05", endDate: "2027-06-30", capacity: "60" }), actor);
    expect(await listBatchesAdmin(cid)).toMatchObject([
      { name: "Morning", startDate: "2027-01-05", endDate: "2027-06-30", isOpenForEnrolment: false, capacity: 60 },
      { name: "Evening", startDate: "2027-03-01", endDate: "", isOpenForEnrolment: true },
    ]);
    expect((await Batch.findById(late).lean())!.startDate.toISOString()).toBe("2027-02-28T18:30:00.000Z");
    await updateBatch(late, batchSchema.parse({ name: "Evening batch", startDate: "2027-03-02" }), actor);
    expect((await listBatchesAdmin(cid))[1]).toMatchObject({ name: "Evening batch", isOpenForEnrolment: false });
    await deleteBatch(late, actor);
    await expect(deleteBatch(late, actor)).rejects.toBeInstanceOf(NotFoundError);
    await expect(createBatch(new mongoose.Types.ObjectId().toString(), batchSchema.parse({ name: "A", startDate: "2027-01-01" }), actor)).rejects.toBeInstanceOf(NotFoundError);
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run tests/integration/admin-batches.test.ts`
Expected: FAIL with "Cannot find package '@/lib/admin/catalog/batches'".

- [ ] **Step 3: Implement**

In `lib/db/models/batch.ts`, add `capacity: { type: Number, default: null, min: 1 },` after `isOpenForEnrolment`.

`lib/admin/catalog/batches.ts`
```ts
import { z } from "zod";
import { writeAudit } from "@/lib/audit/write-audit";
import { connectDB } from "@/lib/db/connect";
import { Batch, Course } from "@/lib/db/models";
import type { Actor } from "../actor";
import { istDate, toDateInput } from "../dates";
import { NotFoundError } from "../errors";
import { checkbox, optionalInt, requiredText } from "../form-data";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date");

export const batchSchema = z
  .object({
    name: requiredText("Batch name", 120),
    startDate: day,
    endDate: z.preprocess((v) => (typeof v === "string" ? v : ""), z.union([z.literal(""), day])),
    isOpenForEnrolment: checkbox,
    capacity: optionalInt("Capacity", 1, 100000),
  })
  .refine((v) => !v.endDate || v.endDate >= v.startDate, { path: ["endDate"], message: "End date must be on or after the start date" });
export type BatchInput = z.infer<typeof batchSchema>;

export type BatchRow = { id: string; name: string; startDate: string; endDate: string; isOpenForEnrolment: boolean; capacity: number | null };

const audit = (actor: Actor, action: string, id: string, meta: Record<string, unknown> = {}) =>
  writeAudit({ actorId: actor.id, actorRole: actor.role, action: `batch.${action}`, targetType: "batch", targetId: id, meta });

const toDoc = (input: BatchInput) => ({
  name: input.name,
  startDate: istDate(input.startDate),
  endDate: input.endDate ? istDate(input.endDate) : null,
  isOpenForEnrolment: input.isOpenForEnrolment,
  capacity: input.capacity,
});

export async function listBatchesAdmin(courseId: string): Promise<BatchRow[]> {
  await connectDB();
  const rows = await Batch.find({ course: courseId }).sort({ startDate: 1, name: 1 }).lean();
  return rows.map((b) => ({
    id: b._id.toString(),
    name: b.name,
    startDate: toDateInput(b.startDate),
    endDate: toDateInput(b.endDate),
    isOpenForEnrolment: b.isOpenForEnrolment ?? true,
    capacity: b.capacity ?? null,
  }));
}

export async function createBatch(courseId: string, input: BatchInput, actor: Actor): Promise<string> {
  await connectDB();
  if (!(await Course.exists({ _id: courseId }))) throw new NotFoundError("This course");
  const doc = await Batch.create({ course: courseId, ...toDoc(input) });
  await audit(actor, "created", doc._id.toString(), { course: courseId, name: input.name });
  return doc._id.toString();
}

export async function updateBatch(id: string, input: BatchInput, actor: Actor): Promise<void> {
  await connectDB();
  const res = await Batch.updateOne({ _id: id }, { $set: toDoc(input) });
  if (res.matchedCount === 0) throw new NotFoundError("This batch");
  await audit(actor, "updated", id, { name: input.name, isOpenForEnrolment: input.isOpenForEnrolment });
}

/** Step 4 must refuse this while the batch has enrolments. */
export async function deleteBatch(id: string, actor: Actor): Promise<void> {
  await connectDB();
  const doc = await Batch.findByIdAndDelete(id).lean();
  if (!doc) throw new NotFoundError("This batch");
  await audit(actor, "deleted", id, { course: doc.course.toString(), name: doc.name });
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/integration/admin-batches.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Batch actions and manager**

Append to `app/admin/courses/actions.ts` (and add `batchSchema, createBatch, deleteBatch, updateBatch` to its imports from `@/lib/admin/catalog/batches`):
```ts
export async function saveBatch(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const parsed = batchSchema.safeParse(formValues(fd));
  if (!parsed.success) return invalid(parsed.error);
  const id = String(fd.get("id") ?? "");
  try {
    if (id) await updateBatch(id, parsed.data, actor);
    else await createBatch(String(fd.get("courseId")), parsed.data, actor);
  } catch (err) {
    return toFormError(err);
  }
  updateTag(CACHE_TAGS.catalog); // course pages list open batches
  refresh();
  return { ok: true, at: Date.now(), message: id ? "Batch saved." : "Batch added." };
}

export async function removeBatch(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  try {
    await deleteBatch(String(fd.get("id")), actor);
  } catch (err) {
    return toFormError(err);
  }
  updateTag(CACHE_TAGS.catalog);
  refresh();
  return { ok: true, at: Date.now() };
}
```

`components/admin/catalog/batch-manager.tsx`
```tsx
"use client";

import { removeBatch, saveBatch } from "@/app/admin/courses/actions";
import { DeleteButton } from "@/components/admin/delete-button";
import { CheckboxField, DateField, NumberField, TextField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { StatusPill } from "@/components/admin/table";
import type { BatchRow } from "@/lib/admin/catalog/batches";

function BatchForm({ courseId, batch }: { courseId: string; batch?: BatchRow }) {
  const { state, pending, fe, formProps } = useAdminAction(saveBatch, { resetOnSuccess: !batch });
  const p = batch ? `b-${batch.id}-` : "b-new-";
  return (
    <form {...formProps} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <div className="sm:col-span-2 lg:col-span-4"><FormAlert state={state} /></div>
      <input type="hidden" name="courseId" value={courseId} />
      {batch && <input type="hidden" name="id" value={batch.id} />}
      <TextField idPrefix={p} name="name" label="Batch name" defaultValue={batch?.name} required error={fe.name} />
      <DateField idPrefix={p} name="startDate" label="Start date" defaultValue={batch?.startDate} required error={fe.startDate} />
      <DateField idPrefix={p} name="endDate" label="End date (optional)" defaultValue={batch?.endDate} error={fe.endDate} />
      <NumberField idPrefix={p} name="capacity" label="Seats (optional)" defaultValue={batch?.capacity} min={1} error={fe.capacity} />
      <CheckboxField idPrefix={p} name="isOpenForEnrolment" label="Open for enrolment" defaultChecked={batch?.isOpenForEnrolment ?? true} />
      <div className="flex items-center sm:col-span-2 lg:col-span-3 lg:justify-end">
        <SubmitButton pending={pending} size="sm">{batch ? "Save batch" : "Add batch"}</SubmitButton>
      </div>
    </form>
  );
}

export function BatchManager({ courseId, batches }: { courseId: string; batches: BatchRow[] }) {
  return (
    <section aria-labelledby="batches-heading" className="mt-10">
      <h2 id="batches-heading" className="text-xl font-bold">Batches</h2>
      <p className="mt-1 text-sm text-slate-600">Students pick one open batch when they buy this course. Closed batches stay hidden from the course page.</p>
      <ul className="mt-4 space-y-3">
        {batches.map((b) => (
          <li key={b.id} className="rounded-2xl border border-navy-100 bg-white">
            <details>
              <summary className="flex min-h-14 cursor-pointer flex-wrap items-center gap-3 px-4 py-3">
                <span className="font-semibold">{b.name}</span>
                <span className="text-sm text-slate-600">from {b.startDate}{b.endDate ? ` to ${b.endDate}` : ""}</span>
                <StatusPill on={b.isOpenForEnrolment} onLabel="Open" offLabel="Closed" />
              </summary>
              <div className="border-t border-navy-50 p-4">
                <BatchForm courseId={courseId} batch={b} />
                <div className="mt-3"><DeleteButton action={removeBatch} id={b.id} label="Delete batch" confirmText={`Delete batch "${b.name}"?`} /></div>
              </div>
            </details>
          </li>
        ))}
      </ul>
      <div className="mt-4 rounded-2xl border border-dashed border-navy-200 bg-white p-4">
        <h3 className="mb-3 text-sm font-semibold">Add a batch</h3>
        <BatchForm courseId={courseId} />
      </div>
    </section>
  );
}
```
Every `BatchForm` passes its row prefix (`idPrefix`, from the Task 1 field kit), so several batch forms on one page never share element ids.

In `app/admin/courses/[id]/page.tsx`, load `listBatchesAdmin(id)` in the same `Promise.all`, and replace the Task 7 comment with:
```tsx
<BatchManager courseId={course.id} batches={batches} />
```
with `import { BatchManager } from "@/components/admin/catalog/batch-manager";` and `import { listBatchesAdmin } from "@/lib/admin/catalog/batches";`.

- [ ] **Step 6: Check in the browser, then commit**

In the browser:
1. Add two batches to a published course. The open one should appear on the public course page under batches, and a closed one should not.
2. Set an end date before the start date. The error should appear and the typed values should stay.

Then `npm run lint && npm run typecheck && npm test`, and commit:
```bash
git add lib/db/models/batch.ts lib/admin/catalog/batches.ts app/admin/courses components/admin tests/integration/admin-batches.test.ts
git commit -m "feat(admin): manage course batches"
```

---

### Task 8: End-to-end tests, documentation and build check

**Files:**
- Create: `tests/e2e/admin-catalogue.spec.ts`, `tests/e2e/fixtures/photo.png` (a small PNG committed as a test fixture)
- Modify: `scripts/e2e-server.ts` (seed `catalog-admin@example.com`), `README.md`

**Interfaces:**
- Consumes: `latestCode` (from `tests/e2e/helpers/outbox.ts`), and every admin page above.

- [ ] **Step 1: Seed a dedicated admin and add a fixture**

In `scripts/e2e-server.ts`, after the existing `seedUser` calls:
```ts
  await seedUser({ email: "catalog-admin@example.com", name: "Catalogue Admin", role: "admin" }); // used only by admin-catalogue.spec.ts
```
A separate email keeps this spec clear of the 60-second resend gap that `auth.spec.ts` triggers for `admin@example.com`.

Create the fixture once:
```bash
node -e "require('sharp')({create:{width:400,height:400,channels:3,background:'#c9a227'}}).png().toFile('tests/e2e/fixtures/photo.png')"
```

- [ ] **Step 2: Write the end-to-end spec**

`tests/e2e/admin-catalogue.spec.ts`
```ts
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { latestCode } from "./helpers/outbox";

test.describe.configure({ mode: "serial" });

const ADMIN = "catalog-admin@example.com";
const stamp = Date.now().toString(36);
const CATEGORY = `Bank Exams ${stamp}`;
const FACULTY = `Ravi Teacher ${stamp}`;
const COURSE = `Bank PO Course ${stamp}`;

let page: Page;

test.beforeAll(async ({ browser }, info) => {
  // One run is enough: the admin account is shared and login codes are throttled per email.
  test.skip(info.project.name !== "desktop", "desktop only");
  page = await browser.newPage();
  const since = new Date(Date.now() - 1000);
  await page.goto("/login?next=%2Fadmin");
  await page.getByLabel("Email address").fill(ADMIN);
  await page.getByRole("button", { name: "Send code" }).click();
  await page.getByLabel("6-digit code").fill(await latestCode(page.request, ADMIN, since));
  await page.getByRole("button", { name: "Verify and continue" }).click();
  await expect(page).toHaveURL(/\/admin$/);
});

test.afterAll(async () => page?.close());

test("signed-out visitors cannot open admin screens", async ({ browser }) => {
  const anon = await browser.newPage();
  await anon.goto("/admin/courses");
  await expect(anon).toHaveURL(/\/login\?next=%2Fadmin%2Fcourses$/);
  await anon.close();
});

test("create an exam category and see it on the website", async () => {
  await page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name: "Exam categories" }).click();
  await page.getByRole("link", { name: "New category" }).click();
  await page.getByLabel("Name", { exact: true }).fill(CATEGORY);
  await page.getByLabel("Short name").fill("Bank");
  await page.getByRole("button", { name: "Create category" }).click();
  await expect(page.getByText("Created.")).toBeVisible();
  await expect(page.getByRole("link", { name: CATEGORY })).toBeVisible();

  await page.goto(`/exams/bank-exams-${stamp}`);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(CATEGORY);
});

test("create a faculty profile with a photo", async () => {
  await page.goto("/admin/faculty/new");
  await page.getByLabel("Photo").setInputFiles(path.join(__dirname, "fixtures/photo.png"));
  await page.getByLabel("Full name").fill(FACULTY);
  await page.getByLabel("Title").fill("Quantitative Aptitude");
  await page.getByRole("button", { name: "Create profile" }).click();
  await expect(page.getByText("Created.")).toBeVisible();

  await page.goto("/about#faculty");
  const img = page.getByRole("img", { name: FACULTY });
  await expect(img).toBeVisible();
  await expect(img).toHaveAttribute("src", /media/);
});

test("create a course with a batch, publish it, then hide it", async () => {
  await page.goto("/admin/courses/new");
  await page.getByLabel("Course title").fill(COURSE);
  await page.getByLabel("Exam category").selectOption({ label: CATEGORY });
  await page.getByLabel("Short description").fill("Complete preparation for bank PO exams.");
  await page.getByLabel("Price (₹)").fill("4999");
  await page.getByLabel("MRP (₹, optional)").fill("3999");
  await page.getByLabel("Syllabus").fill("# Reasoning\n- Puzzles\n- Seating arrangement");
  await page.getByRole("checkbox", { name: FACULTY }).check();
  await page.getByRole("button", { name: "Create course" }).click();
  // MRP below price is rejected and what was typed is kept
  await expect(page.getByText("MRP must be at least the price")).toBeVisible();
  await expect(page.getByLabel("Course title")).toHaveValue(COURSE);

  await page.getByLabel("MRP (₹, optional)").fill("6999");
  await page.getByLabel("Published (visible on the website)").check();
  await page.getByRole("button", { name: "Create course" }).click();
  await expect(page.getByText("Created.")).toBeVisible();

  const addBatch = page.locator("section", { has: page.getByRole("heading", { name: "Batches" }) }).locator("form").last();
  await addBatch.getByLabel("Batch name").fill("Morning batch");
  await addBatch.getByLabel("Start date").fill("2027-01-10");
  await addBatch.getByRole("button", { name: "Add batch" }).click();
  await expect(page.getByText("Batch added.")).toBeVisible();

  await page.goto(`/courses/bank-po-course-${stamp}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(COURSE);
  await expect(page.getByText("₹4,999").first()).toBeVisible();
  await expect(page.getByText("Morning batch")).toBeVisible();
  await expect(page.getByText(FACULTY).first()).toBeVisible();
  await expect(page.getByText("Seating arrangement")).toBeAttached();

  await page.goBack();
  await page.getByLabel("Published (visible on the website)").uncheck();
  await page.getByRole("button", { name: "Save course" }).click();
  await expect(page.getByText("Saved. The website now shows these changes.")).toBeVisible();
  const res = await page.request.get(`/courses/bank-po-course-${stamp}`);
  expect(res.status()).toBe(404);
});

test("a category with courses cannot be deleted", async () => {
  await page.goto("/admin/exam-categories");
  await page.getByRole("link", { name: CATEGORY }).click();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete category" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "This category has 1 course" })).toBeVisible();
});
```

- [ ] **Step 3: Run the suites**

Stop any dev server you started on port 3100, so Playwright starts a fresh one with the new seed. Then run:
```bash
npm run lint && npm run typecheck && npm test && npm run test:e2e
```
Expected: everything passes, and the server log shows no `[WebServer] Error` lines.

Then run the production build against a seeded in-memory database (the same throwaway check as step 2: seed, then `next build` with `MONGODB_URI`, `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL` set). The expected result:
- The build succeeds.
- `/media/[id]` and the `/admin/*` routes are listed as dynamic or partially prerendered.
- If any `[id]` admin page fails prerender validation, add `export async function generateStaticParams() { return [{ id: "000000000000000000000000" }]; }` to that page, as done for `/guardian-consent/[token]`. The page already returns `notFound()` for that id.

- [ ] **Step 4: Document**

Add an "Admin panel" section to `README.md`, after "Accounts and login", covering:
- **What the admin can manage now:** exam categories, subjects with chapters and topics, faculty profiles, and courses with their batches. The other admin areas arrive in later steps.
- **How changes go live:** saving refreshes the public pages immediately. New courses start hidden until "Published" is ticked.
- **Deleting:** a category or course that is still in use cannot be deleted, and the message explains why. Deleting a subject or chapter also deletes the chapters and topics inside it. Unticking "Published" hides an item without deleting it.
- **Syllabus format:** `# Section` lines followed by one topic per line.
- **Images:** JPG, PNG or WebP up to 4 MB. They are resized to WebP and stored in MongoDB (`mediaimages`), and served from `/media/<id>` with a one-year cache. Step 6 may move them to file storage.

Also update the "Content" section: categories, courses, batches and faculty are now edited in `/admin`, and the remaining collections stay database-only until step 3b.

- [ ] **Step 5: Commit**

```bash
git add tests/e2e/admin-catalogue.spec.ts tests/e2e/fixtures/photo.png scripts/e2e-server.ts README.md
git commit -m "test(admin): end-to-end catalogue management; document the admin panel"
```

---

## Self-review

**Spec coverage (§11 step 3, first half; §6.14 "Academic setup", "Courses and batches", and faculty profiles from "Website content"; §5.2; §5.6 faculty):**
- Exam categories (`name`, `slug`, `description`, `order`, plus the existing `shortName`/`isPublished`): Task 3. The `banner` field in §5.2 is not used by any page yet; it can be added when a page shows it.
- Subjects (`name`, `examCategories[]`), chapters (`subject`, `name`, `order`) and topics (`chapter`, `name`, `order`): Task 4.
- Courses (every §5.2 field: basics, pricing and validity, flags, `subjects[]`, `faculty[]`, `thumbnail`, syllabus): Task 6. The spec describes the syllabus as "rich text"; this plan keeps the existing structured `{title, items}` sections that the public page already renders, edited through a simple text format.
- Batches (`course`, `name`, `startDate`, `endDate`, `isOpenForEnrolment`, `capacity?`): Task 7.
- Faculty (every §5.6 field except `user?`, which links a teacher login in step 4): Task 5.
- Server-side role checks on every page and action: Global Constraints, `requireRole` in each page and `adminActor()` in each action.
- Audit log for every admin change: written in every create, update and delete.
- Changes show on the public site immediately: `updateTag(CACHE_TAGS.catalog | people)` in actions.
- Images (the user's choice): Task 2, used in Tasks 5 and 6.
- Deferred to 3b by the user's decision: site content sections, testimonials, free resources, FAQs, announcements and enquiries.
- Notes left for step 4: course and batch deletes must also check enrolments and payments (comments in `deleteCourse` and `deleteBatch`).

**Placeholder scan:** none. Every step has full code, except the two list pages that are spelled out in full in Task 3 and repeated in full for subjects, faculty and courses.

**Type consistency:**
- `Actor` is `{ id, role }` everywhere.
- Services take `(input, actor)`, or `(input, image, actor)` for faculty and courses.
- `AdminFormState` is shared by every action, `useAdminAction`, `FormAlert` and `DeleteButton`.
- `imageFromForm` returns `{ url, uploaded, replaced }` and is used the same way in both image actions.
- Option lists are `{ value, label }[]` from `examCategoryOptions`, `subjectOptions` and `facultyOptions`.
- Batch dates are `YYYY-MM-DD` strings in forms and rows, and `Date` in the database through `istDate`/`toDateInput`.
