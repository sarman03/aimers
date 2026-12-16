# Admin Website Content (Step 3b) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The admin can edit every website text section (homepage hero, about, vision and mission, why choose, contact details, social links, WhatsApp), manage testimonials, free resources, FAQs and announcements, and work through enquiries from `/admin`. Public announcements appear as a notice bar on the website.

**Architecture:** This plan reuses the step 3a pattern:
- Services in `lib/admin/content/` hold the Zod schemas and the database and audit work. They have no Next.js dependency and are tested with Vitest.
- Thin `"use server"` actions call `adminActor()`, parse the form, call the service, then call `updateTag(...)` and either `refresh()` or redirect.
- Client forms use `useAdminAction` and the field kit in `components/admin/fields.tsx`. Field ids come from `useId`, a failed save focuses the first invalid field, and a submitted form resets when Next hides the page.

The website's text sections already live in `sitecontents` as one typed document per key (`SiteContentMap` in `lib/content/site-content.ts`). Each key gets its own schema that produces exactly that type, so no public page changes. Announcements are new: a model, an admin screen, and a cached `getPublicAnnouncement()` read by the public layout.

**Tech Stack:** Next.js 16.5 (Cache Components, server actions, `updateTag`/`refresh`), Mongoose 9, Zod 4, React 19, Tailwind 4, Vitest 5 with mongodb-memory-server, and Playwright.

**Spec:** `docs/superpowers/specs/2026-12-16-aimers-platform-design.md`:
- §6.14 "Website content" and "Enquiries and feedback"
- §5.4 announcements
- §5.6 siteContent, testimonials, freeResources, faqs and enquiries
- §11 step 3

Step 3a's plan (`docs/superpowers/plans/2026-12-16-admin-catalogue.md`) defines the helpers reused here.

Decisions made on 2026-12-16:
- Step 3 is delivered in two halves; this is half 3b.
- Announcements get the admin screen and a public notice bar now. Student and batch announcements appear on the dashboards in step 5.
- Testimonials stay admin-only. Earlier in the build you asked that results be admins-only for now, so the screen stores testimonials and their consent but no public page shows them yet.

## Global Constraints

- Every admin page calls `requireRole(["admin"], <path>)` and exports `instant = false`. Every admin server action calls `adminActor()`.
- Every create, update and delete writes an audit entry through `writeAudit`.
- Lessons from 3a that apply to all new forms:
  - Use the field kit, so ids come from `useId`.
  - Use `useAdminAction` for submission. It submits through `onSubmit`, keeps input after errors, focuses the first invalid field, and resets on hide after a successful submit.
  - In end-to-end tests, find fields by role with exact names (`getByRole("textbox", { name, exact: true })`), and wait for each page's `h1` before using its form. Next keeps hidden copies of visited pages in the DOM, and `getByLabel` would match them.
- Public data refreshes through tags in `lib/content/cache-tags.ts`:
  - `site-content`: text sections.
  - `people`: testimonials.
  - `resources`: free resources and FAQs.
  - `announcements`: new in this plan.
- Links that admins type are either an internal path starting with `/` (but not `//`) or an `http(s)://` URL. Social links must be `https://`. Nothing else is accepted, which rules out `javascript:` URLs.
- Accessibility (carried over from step 1):
  - Contrast of at least 4.5:1.
  - Touch targets of at least 44px.
  - Every control has a label.
  - Errors are announced with `role="alert"` and linked to their field with `aria-describedby`.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## File structure

```
lib/admin/form-data.ts          + linkField(), optionalUrl, optionalEmail, collectRows(), parseBlocks()/formatBlocks()
lib/admin/dates.ts              + istDateTime(), toDateTimeInput()
lib/format.ts                   + formatDateTime()
lib/content/cache-tags.ts       + announcements
lib/content/site-content.ts     + WHY_ICONS constant
lib/content/announcements.ts    getPublicAnnouncement() (cached, public)
lib/admin/content/site-sections.ts   SITE_SECTIONS, SECTION_SCHEMAS, getSiteSectionAdmin, saveSiteSection
lib/admin/content/testimonials.ts    schema + service
lib/admin/content/faqs.ts            schema + service
lib/admin/content/free-resources.ts  schema + service
lib/admin/content/announcements.ts   schema + service
lib/admin/content/enquiries.ts       list + update
lib/admin/catalog/batches.ts    + batchOptions()
lib/db/models/announcement.ts   new; enquiry.ts gains adminNote
components/admin/fields.tsx     + DateTimeField
components/admin/admin-nav.tsx  regrouped navigation
components/admin/content/*      forms
components/brand/announcement-bar.tsx   public notice bar
app/admin/website/...           hub, sections/[key], testimonials, free-resources, faqs
app/admin/announcements/...     list, new, [id]
app/admin/enquiries/...         list with status tabs
```

---

### Task 1: Shared helpers, navigation and the Website hub

**Files:**
- Modify: `lib/admin/form-data.ts`, `lib/admin/dates.ts`, `lib/format.ts`, `lib/content/cache-tags.ts`, `lib/content/site-content.ts`, `components/admin/fields.tsx`, `components/admin/admin-nav.tsx`, `app/admin/page.tsx`
- Create: `app/admin/website/page.tsx`, `tests/unit/admin-content-helpers.test.ts`

**Interfaces:**
- Produces:
  - `linkField(label: string, required: boolean)` (Zod; returns `string`, `""` when optional and blank)
  - `optionalUrl` (Zod; `""` or an `https://` URL)
  - `optionalEmail` (Zod; `""` or an email)
  - `collectRows(fd, prefix, fields, max, isBlank): Record<string, string>[]`
  - `parseBlocks(text): { blocks: { title: string; body: string }[]; error?: string }` and `formatBlocks(blocks): string`
  - `istDateTime("YYYY-MM-DDTHH:mm"): Date` and `toDateTimeInput(d): string`
  - `formatDateTime(iso: string): string`, for example "10 Jan 2027, 9:30 am"
  - `CACHE_TAGS.announcements = "announcements"`
  - `WHY_ICONS` (the list behind `WhyIcon`)
  - `<DateTimeField>`
  - Admin nav items: Overview, Exam categories, Subjects, Courses, Faculty, Website, Announcements, Enquiries

- [ ] **Step 1: Write the failing unit test**

`tests/unit/admin-content-helpers.test.ts`
```ts
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { collectRows, formatBlocks, linkField, optionalEmail, optionalUrl, parseBlocks } from "@/lib/admin/form-data";
import { istDateTime, toDateTimeInput } from "@/lib/admin/dates";
import { formatDateTime } from "@/lib/format";

describe("link fields", () => {
  it("accepts internal paths and http(s) URLs only", () => {
    const req = linkField("Button link", true);
    expect(req.parse(" /courses ")).toBe("/courses");
    expect(req.parse("https://aimers.in/x?y=1")).toBe("https://aimers.in/x?y=1");
    for (const bad of ["", "javascript:alert(1)", "//evil.com", "courses", "ftp://x"]) expect(req.safeParse(bad).success).toBe(false);
    expect(linkField("Link", false).parse("")).toBe("");
  });

  it("requires https for social links and validates emails", () => {
    expect(optionalUrl.parse("")).toBe("");
    expect(optionalUrl.parse("https://instagram.com/aimers")).toBe("https://instagram.com/aimers");
    expect(optionalUrl.safeParse("http://instagram.com/aimers").success).toBe(false);
    expect(optionalEmail.parse(" ")).toBe("");
    expect(optionalEmail.safeParse("not-an-email").success).toBe(false);
    expect(z.object({ e: optionalEmail }).parse({ e: "Hello@Aimers.in" })).toEqual({ e: "hello@aimers.in" });
  });
});

describe("collectRows", () => {
  it("reads numbered rows and skips blank ones", () => {
    const fd = new FormData();
    fd.append("item0_icon", "live");
    fd.append("item0_title", " Live classes ");
    fd.append("item0_description", "Ask questions");
    fd.append("item1_icon", "tests");
    fd.append("item1_title", "");
    fd.append("item1_description", "");
    expect(collectRows(fd, "item", ["icon", "title", "description"], 8, (r) => !r.title && !r.description)).toEqual([
      { icon: "live", title: "Live classes", description: "Ask questions" },
    ]);
  });
});

describe("headed text blocks", () => {
  it("parses '# Title' blocks with paragraph bodies and round-trips", () => {
    const text = "# Our philosophy\nConcepts first.\nThen practice.\n\n# Our method\nLive classes.";
    const parsed = parseBlocks(text);
    expect(parsed.blocks).toEqual([
      { title: "Our philosophy", body: "Concepts first. Then practice." },
      { title: "Our method", body: "Live classes." },
    ]);
    expect(parseBlocks(formatBlocks(parsed.blocks)).blocks).toEqual(parsed.blocks);
    expect(parseBlocks("text before any heading").error).toMatch(/Start with a heading/);
  });
});

describe("date-time helpers", () => {
  it("round-trips datetime-local values in India time", () => {
    const d = istDateTime("2027-01-10T09:30");
    expect(d.toISOString()).toBe("2027-01-10T04:00:00.000Z");
    expect(toDateTimeInput(d)).toBe("2027-01-10T09:30");
    expect(toDateTimeInput(null)).toBe("");
    expect(formatDateTime("2027-01-10T04:00:00.000Z")).toMatch(/^10 Jan 2027, 9:30\sam$/i);
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run tests/unit/admin-content-helpers.test.ts`
Expected: FAIL. `linkField` is not exported.

- [ ] **Step 3: Implement the helpers**

Append to `lib/admin/form-data.ts`:
```ts
const LINK_RE = /^(\/(?!\/)[^\s]*|https?:\/\/[^\s/$.?#][^\s]*)$/i;

/** An internal path ("/courses") or an http(s) URL. Anything else, including javascript: and protocol-relative URLs, is refused. */
export const linkField = (label: string, required: boolean) =>
  z.preprocess(
    (v) => (typeof v === "string" ? v.trim() : ""),
    required
      ? z.string().min(1, `${label} is required`).max(500).regex(LINK_RE, 'Use a page path such as "/courses" or a full https:// link')
      : z.union([z.literal(""), z.string().max(500).regex(LINK_RE, 'Use a page path such as "/courses" or a full https:// link')]),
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
```

Append to `lib/admin/dates.ts`:
```ts
/** "2027-01-10T09:30" from <input type="datetime-local"> → that moment in India. */
export function istDateTime(value: string): Date {
  return new Date(`${value}:00+05:30`);
}

/** Date → "YYYY-MM-DDTHH:mm" in India time, for <input type="datetime-local">. */
export function toDateTimeInput(d: Date | null | undefined): string {
  if (!d) return "";
  return new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(0, 16);
}
```

Append to `lib/format.ts`:
```ts
const dateTimeFmt = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: "Asia/Kolkata",
});

export function formatDateTime(iso: string): string {
  return dateTimeFmt.format(new Date(iso));
}
```

In `lib/content/cache-tags.ts` add `announcements: "announcements",` to `CACHE_TAGS`.

In `lib/content/site-content.ts` replace the `WhyIcon` type with a constant plus a derived type:
```ts
export const WHY_ICONS = ["faculty", "live", "tests", "practice", "analysis", "affordable", "support", "material"] as const;
export type WhyIcon = (typeof WHY_ICONS)[number];
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/unit/admin-content-helpers.test.ts`
Expected: PASS (6 tests).

- [ ] **Step 5: DateTimeField, navigation and the Website hub**

Add to `components/admin/fields.tsx`, next to `DateField`:
```tsx
export function DateTimeField(p: Base & { defaultValue?: string; required?: boolean }) {
  const id = useFieldIds(p.name);
  return (
    <Wrap {...p} id={id}>
      <input {...a11y(id, p)} type="datetime-local" defaultValue={p.defaultValue} required={p.required} className={inputClass} />
    </Wrap>
  );
}
```

In `components/admin/admin-nav.tsx`, replace `ITEMS`. The labels are shorter so all eight items fit at 1280px:
```ts
const ITEMS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/exam-categories", label: "Exam categories" },
  { href: "/admin/subjects", label: "Subjects" },
  { href: "/admin/courses", label: "Courses" },
  { href: "/admin/faculty", label: "Faculty" },
  { href: "/admin/website", label: "Website" },
  { href: "/admin/announcements", label: "Announcements" },
  { href: "/admin/enquiries", label: "Enquiries" },
];
```
Step 3a's end-to-end spec clicks the nav link "Exam categories". That name is unchanged.

`app/admin/website/page.tsx`
```tsx
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PageHeader } from "@/components/admin/page-header";
import { SITE_SECTIONS } from "@/lib/admin/content/site-sections";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

const LISTS = [
  { href: "/admin/website/faqs", label: "FAQs", description: "Questions and answers on the FAQ page." },
  { href: "/admin/website/free-resources", label: "Free resources", description: "Demo lectures, sample tests, notes and articles." },
  { href: "/admin/website/testimonials", label: "Testimonials", description: "Student results and quotes, with consent. Not shown publicly yet." },
];

function Card({ href, label, description }: { href: string; label: string; description: string }) {
  return (
    <li className="relative rounded-2xl border border-navy-100 bg-white p-5 transition hover:border-gold-300 hover:shadow-md">
      <h3 className="font-bold">
        <Link href={href} className="after:absolute after:inset-0">{label}</Link>
      </h3>
      <p className="mt-1 text-sm text-slate-600">{description}</p>
      <ArrowRight className="mt-3 h-4 w-4 text-gold-700" aria-hidden />
    </li>
  );
}

export default async function WebsiteHubPage() {
  await requireRole(["admin"], "/admin/website");
  return (
    <>
      <PageHeader title="Website" description="Text, contact details and lists shown on the public website." />
      <h2 className="text-lg font-bold">Page sections</h2>
      <ul className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {SITE_SECTIONS.map((s) => <Card key={s.key} href={`/admin/website/sections/${s.key}`} label={s.label} description={s.description} />)}
      </ul>
      <h2 className="mt-10 text-lg font-bold">Lists</h2>
      <ul className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {LISTS.map((l) => <Card key={l.href} {...l} />)}
      </ul>
    </>
  );
}
```
This page imports `SITE_SECTIONS` from Task 2. Create the hub page in Task 2 Step 5 if you work through the tasks in order. Commit the rest of Task 1 now.

In `app/admin/page.tsx`, change two cards and add one. Import `Megaphone` from lucide-react, and `countNewEnquiries` from `@/lib/admin/content/enquiries` (Task 6). Until Task 6 is done, leave `href` off the Enquiries card.
```tsx
{ title: "Website content", description: "Homepage text, FAQs, resources and testimonials.", icon: LayoutTemplate, href: "/admin/website" },
{ title: "Announcements", description: "Notices on the website and, later, student dashboards.", icon: Megaphone, href: "/admin/announcements" },
{ title: "Enquiries", description: newEnquiries === 1 ? "1 new enquiry." : `${newEnquiries} new enquiries.`, icon: Inbox, href: "/admin/enquiries" },
```
with `const newEnquiries = await countNewEnquiries();` after `requireRole`. Add the Announcements card in Task 5 and the Enquiries change in Task 6, and keep each task's commit self-contained.

- [ ] **Step 6: Lint, typecheck, commit**

```bash
npm run lint && npm run typecheck && npx vitest run tests/unit
git add lib/admin lib/format.ts lib/content components/admin tests/unit/admin-content-helpers.test.ts
git commit -m "feat(admin): link, row, block and date-time helpers; regrouped admin navigation"
```

---

### Task 2: Website text sections

**Files:**
- Create: `lib/admin/content/site-sections.ts`, `app/admin/website/actions.ts`, `app/admin/website/page.tsx` (from Task 1), `app/admin/website/sections/[key]/page.tsx`, `components/admin/content/section-form.tsx`, `tests/integration/admin-site-sections.test.ts`

**Interfaces:**
- Consumes: `SiteContentMap`, `SiteContentKey`, `DEFAULT_SITE_CONTENT`, `WHY_ICONS` (from `lib/content/site-content.ts`); `ENQUIRY_PURPOSES` and `ENQUIRY_PURPOSE_LABELS`; `normalizeIndianNumber`; the Task 1 helpers.
- Produces:
  - `SITE_SECTIONS: { key: SiteContentKey; label: string; description: string; publicPath: string }[]`
  - `isSiteContentKey(v): v is SiteContentKey`
  - `SECTION_SCHEMAS: { [K in SiteContentKey]: z.ZodType<SiteContentMap[K]> }`
  - `getSiteSectionAdmin<K>(key: K): Promise<SiteContentMap[K]>`
  - `saveSiteSection<K>(key: K, data: SiteContentMap[K], actor): Promise<void>`
  - The `saveSiteSectionAction` server action
  - `<SectionForm sectionKey data />`

- [ ] **Step 1: Write the failing integration test**

`tests/integration/admin-site-sections.test.ts`
```ts
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { AuditLog, SiteContent } from "@/lib/db/models";
import { DEFAULT_SITE_CONTENT } from "@/lib/content/site-content";
import { getSiteSectionAdmin, saveSiteSection, SECTION_SCHEMAS } from "@/lib/admin/content/site-sections";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const actor = { id: new mongoose.Types.ObjectId().toString(), role: "admin" as const };

describe("site section schemas", () => {
  it("shapes the hero exactly like SiteContentMap.hero", () => {
    expect(
      SECTION_SCHEMAS.hero.parse({
        eyebrow: "Aimers", headline: "Crack PAU CET", description: "Live classes and tests.",
        primaryLabel: "Explore Courses", primaryHref: "/courses", secondaryLabel: "Talk to us", secondaryHref: "https://wa.me/919876543210",
        highlights: "Live classes\n\nWeekly tests",
      }),
    ).toEqual({
      eyebrow: "Aimers", headline: "Crack PAU CET", description: "Live classes and tests.",
      primaryCta: { label: "Explore Courses", href: "/courses" }, secondaryCta: { label: "Talk to us", href: "https://wa.me/919876543210" },
      highlights: ["Live classes", "Weekly tests"],
    });
    expect(SECTION_SCHEMAS.hero.safeParse({ headline: "x", description: "y", primaryLabel: "a", primaryHref: "javascript:alert(1)", secondaryLabel: "b", secondaryHref: "/x" }).success).toBe(false);
  });

  it("validates the other sections", () => {
    expect(SECTION_SCHEMAS.about.parse({ title: "About", intro: "Intro", sections: "# One\nBody" }).sections).toEqual([{ title: "One", body: "Body" }]);
    expect(SECTION_SCHEMAS.visionMission.safeParse({ vision: "V", mission: "" }).success).toBe(false);
    expect(SECTION_SCHEMAS.whyChoose.parse({ title: "Why", description: "", items: [{ icon: "live", title: "Live", description: "Classes" }] }).items).toHaveLength(1);
    expect(SECTION_SCHEMAS.whyChoose.safeParse({ title: "Why", description: "", items: [{ icon: "rocket", title: "X", description: "Y" }] }).success).toBe(false);
    expect(SECTION_SCHEMAS.contact.safeParse({ phone: "", email: "bad", address: "", hours: "" }).success).toBe(false);
    expect(SECTION_SCHEMAS.social.safeParse({ instagram: "http://insecure.com", youtube: "", facebook: "", telegram: "" }).success).toBe(false);
    const wa = { number: "98765 43210", msg_admission: "a", msg_course: "b", msg_support: "c", msg_general: "d" };
    expect(SECTION_SCHEMAS.whatsapp.parse(wa)).toEqual({ number: "98765 43210", messages: { admission: "a", course: "b", support: "c", general: "d" } });
    expect(SECTION_SCHEMAS.whatsapp.safeParse({ ...wa, number: "12345" }).success).toBe(false);
  });
});

describe("site section service", () => {
  it("falls back to defaults, saves, and audits", async () => {
    expect(await getSiteSectionAdmin("contact")).toEqual(DEFAULT_SITE_CONTENT.contact);
    const contact = { phone: "+91 98765 43210", email: "hello@aimers.in", address: "Ludhiana", hours: "9 to 7" };
    await saveSiteSection("contact", contact, actor);
    await saveSiteSection("contact", { ...contact, hours: "10 to 6" }, actor);
    expect(await getSiteSectionAdmin("contact")).toEqual({ ...contact, hours: "10 to 6" });
    expect(await SiteContent.countDocuments({ key: "contact" })).toBe(1);
    expect(await AuditLog.countDocuments({ action: "site_content.updated", targetId: "contact" })).toBe(2);
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run tests/integration/admin-site-sections.test.ts`
Expected: FAIL. `Cannot find package '@/lib/admin/content/site-sections'`.

- [ ] **Step 3: Implement the service**

`lib/admin/content/site-sections.ts`
```ts
import { z } from "zod";
import { writeAudit } from "@/lib/audit/write-audit";
import { connectDB } from "@/lib/db/connect";
import { SiteContent } from "@/lib/db/models";
import { DEFAULT_SITE_CONTENT, WHY_ICONS, type SiteContentKey, type SiteContentMap } from "@/lib/content/site-content";
import { normalizeIndianNumber } from "@/lib/whatsapp";
import type { Actor } from "../actor";
import { linesToList, linkField, optionalEmail, optionalText, optionalUrl, parseBlocks, requiredText } from "../form-data";

export const SITE_SECTIONS: { key: SiteContentKey; label: string; description: string; publicPath: string }[] = [
  { key: "hero", label: "Homepage banner", description: "Headline, text, buttons and highlights at the top of the homepage.", publicPath: "/" },
  { key: "about", label: "About Aimers", description: "Introduction and sections on the About page and homepage.", publicPath: "/about" },
  { key: "visionMission", label: "Vision & mission", description: "Vision statement and mission points.", publicPath: "/about" },
  { key: "whyChoose", label: "Why choose Aimers", description: "Up to eight reasons, each with an icon.", publicPath: "/" },
  { key: "contact", label: "Contact details", description: "Phone, email, address and hours (footer and Contact page).", publicPath: "/contact" },
  { key: "social", label: "Social links", description: "Instagram, YouTube, Facebook and Telegram links in the footer.", publicPath: "/" },
  { key: "whatsapp", label: "WhatsApp", description: "Number and pre-filled messages for the WhatsApp button.", publicPath: "/contact" },
];

export const isSiteContentKey = (v: unknown): v is SiteContentKey => SITE_SECTIONS.some((s) => s.key === v);

const lines = (label: string, max: number, maxLen: number, min = 0) =>
  z.preprocess(
    (v) => linesToList(typeof v === "string" ? v : ""),
    z.array(z.string().max(maxLen, `Each line must be at most ${maxLen} characters`)).min(min, `Add at least ${min} ${label}`).max(max, `At most ${max} ${label}`),
  );

const blocksText = (label: string, max: number) =>
  z.preprocess((v) => (typeof v === "string" ? v : ""), z.string().max(10000)).superRefine((text, ctx) => {
    const { blocks, error } = parseBlocks(text);
    if (error) ctx.addIssue({ code: "custom", message: error });
    else if (blocks.length > max) ctx.addIssue({ code: "custom", message: `At most ${max} ${label}` });
    else if (blocks.some((b) => b.body.length > 1500)) ctx.addIssue({ code: "custom", message: "Each section's text must be at most 1500 characters" });
  });

const whatsappNumber = z.preprocess(
  (v) => (typeof v === "string" ? v.trim() : ""),
  z.string().refine((v) => v === "" || normalizeIndianNumber(v) !== "", "Enter a 10-digit Indian mobile number, or leave blank to hide the WhatsApp button"),
);

export const SECTION_SCHEMAS: { [K in SiteContentKey]: z.ZodType<SiteContentMap[K]> } = {
  hero: z
    .object({
      eyebrow: optionalText(80),
      headline: requiredText("Headline", 160),
      description: requiredText("Description", 400),
      primaryLabel: requiredText("Main button text", 40),
      primaryHref: linkField("Main button link", true),
      secondaryLabel: requiredText("Second button text", 40),
      secondaryHref: linkField("Second button link", true),
      highlights: lines("highlights", 6, 80),
    })
    .transform((v) => ({
      eyebrow: v.eyebrow,
      headline: v.headline,
      description: v.description,
      primaryCta: { label: v.primaryLabel, href: v.primaryHref },
      secondaryCta: { label: v.secondaryLabel, href: v.secondaryHref },
      highlights: v.highlights,
    })),
  about: z
    .object({ title: requiredText("Title", 80), intro: requiredText("Introduction", 1000), sections: blocksText("sections", 6) })
    .transform((v) => ({ title: v.title, intro: v.intro, sections: parseBlocks(v.sections).blocks })),
  visionMission: z.object({ vision: requiredText("Vision", 600), mission: lines("mission points", 8, 300, 1) }),
  whyChoose: z.object({
    title: requiredText("Title", 80),
    description: optionalText(300),
    items: z
      .array(z.object({ icon: z.enum(WHY_ICONS, { error: "Choose an icon" }), title: requiredText("Reason title", 60), description: requiredText("Reason text", 200) }))
      .min(1, "Add at least one reason")
      .max(8, "At most eight reasons"),
  }),
  contact: z.object({ phone: optionalText(30), email: optionalEmail, address: optionalText(300), hours: optionalText(120) }),
  social: z.object({ instagram: optionalUrl, youtube: optionalUrl, facebook: optionalUrl, telegram: optionalUrl }),
  whatsapp: z
    .object({
      number: whatsappNumber,
      msg_admission: requiredText("Admission message", 300),
      msg_course: requiredText("Course message", 300),
      msg_support: requiredText("Support message", 300),
      msg_general: requiredText("General message", 300),
    })
    .transform((v) => ({
      number: v.number,
      messages: { admission: v.msg_admission, course: v.msg_course, support: v.msg_support, general: v.msg_general },
    })),
};

/** Uncached read for the admin form: stored data merged over the defaults (the same merge the public site uses). */
export async function getSiteSectionAdmin<K extends SiteContentKey>(key: K): Promise<SiteContentMap[K]> {
  await connectDB();
  const doc = await SiteContent.findOne({ key }).lean();
  const defaults = DEFAULT_SITE_CONTENT[key];
  if (!doc || typeof doc.data !== "object" || doc.data === null) return defaults;
  return { ...defaults, ...(doc.data as Partial<SiteContentMap[K]>) };
}

export async function saveSiteSection<K extends SiteContentKey>(key: K, data: SiteContentMap[K], actor: Actor): Promise<void> {
  await connectDB();
  await SiteContent.updateOne({ key }, { $set: { key, data } }, { upsert: true });
  await writeAudit({ actorId: actor.id, actorRole: actor.role, action: "site_content.updated", targetType: "site_content", targetId: key });
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/integration/admin-site-sections.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: The action, the form and the pages**

`app/admin/website/actions.ts`
```ts
"use server";

import { refresh, updateTag } from "next/cache";
import { adminActor } from "@/lib/admin/actor";
import { isSiteContentKey, saveSiteSection, SECTION_SCHEMAS } from "@/lib/admin/content/site-sections";
import { collectRows, formValues, invalid, type AdminFormState } from "@/lib/admin/form-data";
import { CACHE_TAGS } from "@/lib/content/cache-tags";

export async function saveSiteSectionAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const key = fd.get("key");
  if (!isSiteContentKey(key)) return { error: "Unknown section. Reload the page and try again." };
  const raw = formValues(fd);
  if (key === "whyChoose") raw.items = collectRows(fd, "item", ["icon", "title", "description"], 8, (r) => !r.title && !r.description);
  const parsed = SECTION_SCHEMAS[key].safeParse(raw);
  if (!parsed.success) return invalid(parsed.error);
  await saveSiteSection(key, parsed.data as never, actor);
  updateTag(CACHE_TAGS.siteContent);
  refresh();
  return { ok: true, at: Date.now(), message: "Saved. The website now shows these changes." };
}
```

`components/admin/content/section-form.tsx`
```tsx
"use client";

import { saveSiteSectionAction } from "@/app/admin/website/actions";
import { SelectField, TextArea, TextField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { formatBlocks } from "@/lib/admin/form-data";
import { WHY_ICONS, type SiteContentKey, type SiteContentMap } from "@/lib/content/site-content";
import { ENQUIRY_PURPOSE_LABELS, ENQUIRY_PURPOSES } from "@/lib/enquiries/purposes";

const ICON_LABELS: Record<(typeof WHY_ICONS)[number], string> = {
  faculty: "Teacher", live: "Live class", tests: "Tests", practice: "Practice", analysis: "Analysis chart", affordable: "Price tag", support: "Support", material: "Books",
};
const LINK_HINT = 'A page path such as "/courses", or a full https:// link.';

type Props = { [K in SiteContentKey]: { sectionKey: K; data: SiteContentMap[K] } }[SiteContentKey];

export function SectionForm(props: Props) {
  const { state, pending, fe, formProps } = useAdminAction(saveSiteSectionAction);
  return (
    <form {...formProps} className="grid max-w-3xl gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:p-6">
      <FormAlert state={state} />
      <input type="hidden" name="key" value={props.sectionKey} />
      {props.sectionKey === "hero" && (
        <>
          <TextField name="eyebrow" label="Small line above the headline" defaultValue={props.data.eyebrow} error={fe.eyebrow} />
          <TextField name="headline" label="Headline" defaultValue={props.data.headline} required error={fe.headline} hint="The last word is underlined in gold." />
          <TextArea name="description" label="Description" defaultValue={props.data.description} rows={3} required error={fe.description} />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField name="primaryLabel" label="Main button text" defaultValue={props.data.primaryCta.label} required error={fe.primaryLabel} />
            <TextField name="primaryHref" label="Main button link" defaultValue={props.data.primaryCta.href} required error={fe.primaryHref} hint={LINK_HINT} />
            <TextField name="secondaryLabel" label="Second button text" defaultValue={props.data.secondaryCta.label} required error={fe.secondaryLabel} />
            <TextField name="secondaryHref" label="Second button link" defaultValue={props.data.secondaryCta.href} required error={fe.secondaryHref} hint={LINK_HINT} />
          </div>
          <TextArea name="highlights" label="Highlights" defaultValue={props.data.highlights.join("\n")} rows={4} error={fe.highlights} hint="One per line, up to 6. Shown with ticks under the buttons." />
        </>
      )}
      {props.sectionKey === "about" && (
        <>
          <TextField name="title" label="Title" defaultValue={props.data.title} required error={fe.title} />
          <TextArea name="intro" label="Introduction" defaultValue={props.data.intro} rows={4} required error={fe.intro} />
          <TextArea name="sections" label="Sections" defaultValue={formatBlocks(props.data.sections)} rows={12} error={fe.sections} hint='Start each section with "# Title", then its text on the next lines. Up to 6 sections.' />
        </>
      )}
      {props.sectionKey === "visionMission" && (
        <>
          <TextArea name="vision" label="Vision" defaultValue={props.data.vision} rows={3} required error={fe.vision} />
          <TextArea name="mission" label="Mission points" defaultValue={props.data.mission.join("\n")} rows={6} error={fe.mission} hint="One point per line, up to 8." />
        </>
      )}
      {props.sectionKey === "whyChoose" && (
        <>
          <TextField name="title" label="Title" defaultValue={props.data.title} required error={fe.title} />
          <TextArea name="description" label="Description" defaultValue={props.data.description} rows={2} error={fe.description} />
          {fe.items && <p role="alert" className="text-sm text-red-700">{fe.items}</p>}
          <ol className="grid gap-3">
            {Array.from({ length: 8 }, (_, i) => {
              const item = props.data.items[i];
              return (
                <li key={i} className="grid gap-3 rounded-xl border border-navy-100 p-3 sm:grid-cols-[12rem_1fr]">
                  <SelectField name={`item${i}_icon`} label={`Reason ${i + 1}: icon`} options={WHY_ICONS.map((v) => ({ value: v, label: ICON_LABELS[v] }))} defaultValue={item?.icon ?? "faculty"} />
                  <TextField name={`item${i}_title`} label={`Reason ${i + 1}: title`} defaultValue={item?.title} />
                  <TextArea className="sm:col-span-2" name={`item${i}_description`} label={`Reason ${i + 1}: text`} defaultValue={item?.description} rows={2} />
                </li>
              );
            })}
          </ol>
          <p className="text-sm text-slate-600">Leave a reason's title and text empty to remove it.</p>
        </>
      )}
      {props.sectionKey === "contact" && (
        <>
          <TextField name="phone" label="Phone" defaultValue={props.data.phone} error={fe.phone} />
          <TextField name="email" label="Email" type="email" defaultValue={props.data.email} error={fe.email} />
          <TextArea name="address" label="Address" defaultValue={props.data.address} rows={3} error={fe.address} />
          <TextField name="hours" label="Office hours" defaultValue={props.data.hours} error={fe.hours} />
        </>
      )}
      {props.sectionKey === "social" && (
        <>
          {(["instagram", "youtube", "facebook", "telegram"] as const).map((k) => (
            <TextField key={k} name={k} type="url" label={k[0].toUpperCase() + k.slice(1)} defaultValue={props.data[k]} error={fe[k]} hint="Full link starting with https://, or leave blank to hide." />
          ))}
        </>
      )}
      {props.sectionKey === "whatsapp" && (
        <>
          <TextField name="number" label="WhatsApp number" defaultValue={props.data.number} error={fe.number} hint="10-digit mobile number. Leave blank to hide the WhatsApp button." />
          {ENQUIRY_PURPOSES.map((p) => (
            <TextArea key={p} name={`msg_${p}`} label={`Message for "${ENQUIRY_PURPOSE_LABELS[p]}"`} defaultValue={props.data.messages[p]} rows={2} required error={fe[`msg_${p}`]} />
          ))}
        </>
      )}
      <div><SubmitButton pending={pending}>Save</SubmitButton></div>
    </form>
  );
}
```

`app/admin/website/sections/[key]/page.tsx`
```tsx
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { SectionForm } from "@/components/admin/content/section-form";
import { PageHeader } from "@/components/admin/page-header";
import { getSiteSectionAdmin, isSiteContentKey, SITE_SECTIONS } from "@/lib/admin/content/site-sections";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function SiteSectionPage({ params }: PageProps<"/admin/website/sections/[key]">) {
  const { key } = await params;
  await requireRole(["admin"], `/admin/website/sections/${key}`);
  if (!isSiteContentKey(key)) notFound();
  const meta = SITE_SECTIONS.find((s) => s.key === key)!;
  const data = await getSiteSectionAdmin(key);
  return (
    <>
      <PageHeader
        title={meta.label}
        description={meta.description}
        action={
          <Link href={meta.publicPath} target="_blank" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-gold-700 underline-offset-2 hover:underline">
            View on website <ExternalLink className="h-4 w-4" aria-hidden />
          </Link>
        }
      />
      <SectionForm {...({ sectionKey: key, data } as Parameters<typeof SectionForm>[0])} />
    </>
  );
}
```
Also create `app/admin/website/page.tsx` from Task 1 Step 5 now, if you didn't then.

- [ ] **Step 6: Check in the browser, then commit**

In the browser:
1. Change the homepage headline. `/` should show the new headline.
2. Enter a WhatsApp number of "12345". The error should appear and the field should be focused.
3. Remove a "Why choose" reason by clearing its title and text. The homepage should show one fewer card.
4. Set an Instagram link. The footer should show the icon.

Then `npm run lint && npm run typecheck`, and commit:
```bash
git add lib/admin/content/site-sections.ts app/admin/website components/admin/content/section-form.tsx tests/integration/admin-site-sections.test.ts
git commit -m "feat(admin): edit website text sections, contact details and WhatsApp settings"
```

---

### Task 3: Testimonials

**Files:**
- Create: `lib/admin/content/testimonials.ts`, `app/admin/website/testimonials/actions.ts`, `app/admin/website/testimonials/page.tsx`, `app/admin/website/testimonials/new/page.tsx`, `app/admin/website/testimonials/[id]/page.tsx`, `components/admin/content/testimonial-form.tsx`, `tests/integration/admin-testimonials.test.ts`

**Interfaces:**
- Consumes: the image store (`imageFromForm`, `deleteImageByUrl`) and the Task 1 helpers.
- Produces:
  - `testimonialSchema`
  - `type TestimonialRow = { id; studentName; photo: string | null; exam; year; achievement; quote; consentRecorded; isPublished; order }`
  - `listTestimonialsAdmin()`, `getTestimonialAdmin(id)`
  - `createTestimonial(input, photo, actor)`, `updateTestimonial(id, input, photo, actor)`
  - `deleteTestimonial(id, actor)`, which also deletes the photo

- [ ] **Step 1: Write the failing integration test**

`tests/integration/admin-testimonials.test.ts`
```ts
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { AuditLog, Testimonial } from "@/lib/db/models";
import { createTestimonial, deleteTestimonial, listTestimonialsAdmin, testimonialSchema, updateTestimonial } from "@/lib/admin/content/testimonials";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const actor = { id: new mongoose.Types.ObjectId().toString(), role: "admin" as const };
const input = (over: Record<string, unknown> = {}) =>
  testimonialSchema.parse({ studentName: "Harpreet Kaur", exam: "PAU CET", year: "2026", achievement: "Rank 12", quote: "The tests helped a lot.", consentRecorded: "on", isPublished: "on", order: "", ...over });

describe("testimonials", () => {
  it("cannot be published without recorded consent", () => {
    const r = testimonialSchema.safeParse({ studentName: "A", exam: "PAU CET", year: "2026", quote: "Q", isPublished: "on" });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].path).toEqual(["consentRecorded"]);
    expect(testimonialSchema.safeParse({ studentName: "A", exam: "PAU CET", year: "1999", quote: "Q" }).success).toBe(false);
  });

  it("creates, updates, lists and deletes with audit", async () => {
    const id = await createTestimonial(input(), "/media/aaaaaaaaaaaaaaaaaaaaaaaa", actor);
    await updateTestimonial(id, input({ achievement: "Rank 9", isPublished: undefined }), null, actor);
    expect(await listTestimonialsAdmin()).toMatchObject([{ id, achievement: "Rank 9", isPublished: false, photo: null, year: 2026 }]);
    await deleteTestimonial(id, actor);
    expect(await Testimonial.countDocuments()).toBe(0);
    expect(await AuditLog.countDocuments({ targetType: "testimonial" })).toBe(3);
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run tests/integration/admin-testimonials.test.ts`
Expected: FAIL. `Cannot find package '@/lib/admin/content/testimonials'`.

- [ ] **Step 3: Implement the service**

`lib/admin/content/testimonials.ts`
```ts
import { z } from "zod";
import { writeAudit } from "@/lib/audit/write-audit";
import { connectDB } from "@/lib/db/connect";
import { Testimonial } from "@/lib/db/models";
import { deleteImageByUrl } from "@/lib/media/images";
import type { Actor } from "../actor";
import { NotFoundError } from "../errors";
import { checkbox, intField, optionalText, requiredText } from "../form-data";

export const testimonialSchema = z
  .object({
    studentName: requiredText("Student name", 100),
    exam: requiredText("Exam", 80),
    year: intField("Year", 2000, 2100),
    achievement: optionalText(120),
    quote: requiredText("Quote", 1000),
    consentRecorded: checkbox,
    isPublished: checkbox,
    order: intField("Order", 0, 9999, 0),
  })
  .refine((v) => !v.isPublished || v.consentRecorded, {
    path: ["consentRecorded"],
    message: "Record the student's (or guardian's) consent before publishing",
  });
export type TestimonialInput = z.infer<typeof testimonialSchema>;
export type TestimonialRow = TestimonialInput & { id: string; photo: string | null };

const audit = (actor: Actor, action: string, id: string, meta: Record<string, unknown> = {}) =>
  writeAudit({ actorId: actor.id, actorRole: actor.role, action: `testimonial.${action}`, targetType: "testimonial", targetId: id, meta });

export async function listTestimonialsAdmin(): Promise<TestimonialRow[]> {
  await connectDB();
  const rows = await Testimonial.find().sort({ order: 1, year: -1, createdAt: -1 }).lean();
  return rows.map((t) => ({
    id: t._id.toString(),
    studentName: t.studentName,
    photo: t.photo ?? null,
    exam: t.exam,
    year: t.year,
    achievement: t.achievement ?? "",
    quote: t.quote,
    consentRecorded: t.consentRecorded ?? false,
    isPublished: t.isPublished ?? false,
    order: t.order ?? 0,
  }));
}

export async function getTestimonialAdmin(id: string): Promise<TestimonialRow | null> {
  return (await listTestimonialsAdmin()).find((t) => t.id === id) ?? null;
}

export async function createTestimonial(input: TestimonialInput, photo: string | null, actor: Actor): Promise<string> {
  await connectDB();
  const doc = await Testimonial.create({ ...input, photo });
  await audit(actor, "created", doc._id.toString(), { studentName: input.studentName, consentRecorded: input.consentRecorded });
  return doc._id.toString();
}

export async function updateTestimonial(id: string, input: TestimonialInput, photo: string | null, actor: Actor): Promise<void> {
  await connectDB();
  const res = await Testimonial.updateOne({ _id: id }, { $set: { ...input, photo } });
  if (res.matchedCount === 0) throw new NotFoundError("This testimonial");
  await audit(actor, "updated", id, { consentRecorded: input.consentRecorded, isPublished: input.isPublished });
}

export async function deleteTestimonial(id: string, actor: Actor): Promise<void> {
  await connectDB();
  const doc = await Testimonial.findByIdAndDelete(id).lean();
  if (!doc) throw new NotFoundError("This testimonial");
  await deleteImageByUrl(doc.photo);
  await audit(actor, "deleted", id, { studentName: doc.studentName });
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/integration/admin-testimonials.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Actions, form and pages**

`app/admin/website/testimonials/actions.ts`
```ts
"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { adminActor } from "@/lib/admin/actor";
import { createTestimonial, deleteTestimonial, getTestimonialAdmin, testimonialSchema, updateTestimonial } from "@/lib/admin/content/testimonials";
import { formValues, invalid, toFormError, type AdminFormState } from "@/lib/admin/form-data";
import { CACHE_TAGS } from "@/lib/content/cache-tags";
import { deleteImageByUrl, ImageError, imageFromForm } from "@/lib/media/images";

export async function saveTestimonial(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const parsed = testimonialSchema.safeParse(formValues(fd));
  if (!parsed.success) return invalid(parsed.error);
  const id = String(fd.get("id") ?? "");
  const current = id ? ((await getTestimonialAdmin(id))?.photo ?? null) : null;
  let image;
  try {
    image = await imageFromForm(fd, "photo", current, { maxEdge: 400, actorId: actor.id });
  } catch (err) {
    if (err instanceof ImageError) return { error: "Please correct the highlighted fields.", fieldErrors: { photo: err.message } };
    throw err;
  }
  try {
    if (id) await updateTestimonial(id, parsed.data, image.url, actor);
    else await createTestimonial(parsed.data, image.url, actor);
  } catch (err) {
    await deleteImageByUrl(image.uploaded);
    return toFormError(err);
  }
  await deleteImageByUrl(image.replaced);
  updateTag(CACHE_TAGS.people);
  redirect(`/admin/website/testimonials?done=${id ? "saved" : "created"}`);
}

export async function removeTestimonial(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  try {
    await deleteTestimonial(String(fd.get("id")), actor);
  } catch (err) {
    return toFormError(err);
  }
  updateTag(CACHE_TAGS.people);
  redirect("/admin/website/testimonials?done=deleted");
}
```

`components/admin/content/testimonial-form.tsx`
```tsx
"use client";

import { saveTestimonial } from "@/app/admin/website/testimonials/actions";
import { CheckboxField, NumberField, TextArea, TextField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { ImageField } from "@/components/admin/image-field";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import type { TestimonialRow } from "@/lib/admin/content/testimonials";

export function TestimonialForm({ initial }: { initial?: TestimonialRow }) {
  const { state, pending, fe, formProps } = useAdminAction(saveTestimonial);
  return (
    <form {...formProps} className="grid max-w-3xl gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:grid-cols-2 sm:p-6">
      <div className="sm:col-span-2"><FormAlert state={state} /></div>
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <div className="sm:col-span-2">
        <ImageField name="photo" label="Photo (optional)" current={initial?.photo ?? null} error={fe.photo} hint="Only with the student's consent. JPG, PNG or WebP, up to 4 MB." />
      </div>
      <TextField name="studentName" label="Student name" defaultValue={initial?.studentName} required error={fe.studentName} />
      <TextField name="exam" label="Exam" defaultValue={initial?.exam} required error={fe.exam} hint="e.g. PAU CET" />
      <NumberField name="year" label="Year" defaultValue={initial?.year ?? null} min={2000} max={2100} required error={fe.year} />
      <TextField name="achievement" label="Rank or score (optional)" defaultValue={initial?.achievement} error={fe.achievement} />
      <TextArea className="sm:col-span-2" name="quote" label="Quote" defaultValue={initial?.quote} rows={4} required error={fe.quote} />
      <NumberField name="order" label="Display order" defaultValue={initial?.order ?? 0} min={0} max={9999} error={fe.order} />
      <div className="grid content-end gap-1 sm:col-span-2">
        <CheckboxField name="consentRecorded" label="Consent to publish is recorded" defaultChecked={initial?.consentRecorded} hint="Written consent from the student (or a guardian, if under 18) to show their name, photo and result." />
        {fe.consentRecorded && <p role="alert" className="text-sm text-red-700">{fe.consentRecorded}</p>}
        <CheckboxField name="isPublished" label="Ready to publish" defaultChecked={initial?.isPublished} hint="Testimonials are not shown on the website yet; ticked ones will appear once results go public." />
      </div>
      <div className="sm:col-span-2"><SubmitButton pending={pending}>{initial ? "Save changes" : "Add testimonial"}</SubmitButton></div>
    </form>
  );
}
```
`consentRecorded` is a checkbox with no `aria-invalid`, so after a failed save `useAdminAction` scrolls to the form alert. The field error shows directly under the checkbox.

`app/admin/website/testimonials/page.tsx`
```tsx
import Link from "next/link";
import { Plus } from "lucide-react";
import { Flash } from "@/components/admin/flash";
import { PageHeader } from "@/components/admin/page-header";
import { StatusPill, Table, Td, Th } from "@/components/admin/table";
import { Avatar } from "@/components/ui/avatar";
import { ButtonLink } from "@/components/ui/button";
import { listTestimonialsAdmin } from "@/lib/admin/content/testimonials";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function TestimonialsAdminPage({ searchParams }: PageProps<"/admin/website/testimonials">) {
  await requireRole(["admin"], "/admin/website/testimonials");
  const rows = await listTestimonialsAdmin();
  return (
    <>
      <PageHeader
        title="Testimonials"
        description="Student results and quotes. Not shown on the website yet; results stay admin-only for now."
        action={<ButtonLink href="/admin/website/testimonials/new"><Plus className="h-4 w-4" aria-hidden /> Add testimonial</ButtonLink>}
      />
      <Flash searchParams={searchParams} />
      <Table caption="Testimonials" head={<><Th>Student</Th><Th>Exam</Th><Th>Result</Th><Th>Consent</Th><Th>Status</Th></>}>
        {rows.map((t) => (
          <tr key={t.id}>
            <Td>
              <span className="flex items-center gap-3">
                <Avatar name={t.studentName} photo={t.photo} size={40} />
                <Link href={`/admin/website/testimonials/${t.id}`} className="font-semibold underline-offset-2 hover:underline">{t.studentName}</Link>
              </span>
            </Td>
            <Td>{t.exam} {t.year}</Td>
            <Td className="text-slate-600">{t.achievement}</Td>
            <Td><StatusPill on={t.consentRecorded} onLabel="Recorded" offLabel="Missing" /></Td>
            <Td><StatusPill on={t.isPublished} onLabel="Ready" offLabel="Draft" /></Td>
          </tr>
        ))}
      </Table>
    </>
  );
}
```

`app/admin/website/testimonials/new/page.tsx`
```tsx
import { TestimonialForm } from "@/components/admin/content/testimonial-form";
import { PageHeader } from "@/components/admin/page-header";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function NewTestimonialPage() {
  await requireRole(["admin"], "/admin/website/testimonials/new");
  return (
    <>
      <PageHeader title="Add testimonial" />
      <TestimonialForm />
    </>
  );
}
```

`app/admin/website/testimonials/[id]/page.tsx`
```tsx
import { notFound } from "next/navigation";
import { removeTestimonial } from "../actions";
import { TestimonialForm } from "@/components/admin/content/testimonial-form";
import { DeleteButton } from "@/components/admin/delete-button";
import { PageHeader } from "@/components/admin/page-header";
import { getTestimonialAdmin } from "@/lib/admin/content/testimonials";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function EditTestimonialPage({ params }: PageProps<"/admin/website/testimonials/[id]">) {
  const { id } = await params;
  await requireRole(["admin"], `/admin/website/testimonials/${id}`);
  const t = /^[a-f0-9]{24}$/.test(id) ? await getTestimonialAdmin(id) : null;
  if (!t) notFound();
  return (
    <>
      <PageHeader title={t.studentName} description={`${t.exam} ${t.year}`} />
      <TestimonialForm initial={t} />
      <div className="mt-6">
        <DeleteButton action={removeTestimonial} id={t.id} label="Delete testimonial" confirmText={`Delete the testimonial from "${t.studentName}"?`} />
      </div>
    </>
  );
}
```

- [ ] **Step 6: Check in the browser, then commit**

In the browser:
1. Tick "Ready to publish" without consent. The consent error should appear and the typed text should stay.
2. Add a testimonial with a photo. The list should show it.

Then `npm run lint && npm run typecheck`, and commit:
```bash
git add lib/admin/content/testimonials.ts app/admin/website/testimonials components/admin/content/testimonial-form.tsx tests/integration/admin-testimonials.test.ts
git commit -m "feat(admin): manage testimonials with recorded consent"
```

---

### Task 4: FAQs and free resources

**Files:**
- Create: `lib/admin/content/faqs.ts`, `lib/admin/content/free-resources.ts`, `app/admin/website/faqs/{actions.ts,page.tsx,new/page.tsx,[id]/page.tsx}`, `app/admin/website/free-resources/{actions.ts,page.tsx,new/page.tsx,[id]/page.tsx}`, `components/admin/content/faq-form.tsx`, `components/admin/content/free-resource-form.tsx`, `tests/integration/admin-faqs-resources.test.ts`

**Interfaces:**
- Consumes: `FREE_RESOURCE_TYPES` (models), `FREE_RESOURCE_LABELS` (`components/features/public/free-resource-card.tsx`), `linkField` (Task 1).
- Produces:
  - `faqSchema`, `type FaqRow = { id; question; answer; category; order; isPublished }`, `listFaqsAdmin`, `getFaqAdmin`, `createFaq`, `updateFaq`, `deleteFaq`
  - `freeResourceSchema`, `type FreeResourceRow = { id; type; title; description; url; order; isPublished }`, `listFreeResourcesAdmin`, `getFreeResourceAdmin`, `createFreeResource`, `updateFreeResource`, `deleteFreeResource`

- [ ] **Step 1: Write the failing integration test**

`tests/integration/admin-faqs-resources.test.ts`
```ts
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { AuditLog, Faq, FreeResource } from "@/lib/db/models";
import { FieldError } from "@/lib/admin/errors";
import { createFaq, deleteFaq, faqSchema, listFaqsAdmin, updateFaq } from "@/lib/admin/content/faqs";
import { createFreeResource, deleteFreeResource, freeResourceSchema, listFreeResourcesAdmin, updateFreeResource } from "@/lib/admin/content/free-resources";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const actor = { id: new mongoose.Types.ObjectId().toString(), role: "admin" as const };

describe("FAQs", () => {
  it("creates with a default category, rejects duplicate questions, updates and deletes", async () => {
    const id = await createFaq(faqSchema.parse({ question: "Are classes recorded?", answer: "Not yet.", category: "", isPublished: "on" }), actor);
    expect(await listFaqsAdmin()).toMatchObject([{ id, category: "General", isPublished: true }]);
    await expect(createFaq(faqSchema.parse({ question: "Are classes recorded?", answer: "x" }), actor)).rejects.toBeInstanceOf(FieldError);
    await updateFaq(id, faqSchema.parse({ question: "Are classes recorded?", answer: "In phase 2.", category: "Classes" }), actor);
    expect(await Faq.findById(id).lean()).toMatchObject({ answer: "In phase 2.", category: "Classes", isPublished: false });
    await deleteFaq(id, actor);
    expect(await AuditLog.countDocuments({ targetType: "faq" })).toBe(3);
  });
});

describe("free resources", () => {
  it("accepts only safe links and known types", async () => {
    expect(freeResourceSchema.safeParse({ type: "notes", title: "T", url: "javascript:alert(1)" }).success).toBe(false);
    expect(freeResourceSchema.safeParse({ type: "podcast", title: "T", url: "/x" }).success).toBe(false);
    const id = await createFreeResource(freeResourceSchema.parse({ type: "demo_lecture", title: "Cell biology demo", url: "https://youtu.be/abc", isPublished: "on" }), actor);
    await updateFreeResource(id, freeResourceSchema.parse({ type: "demo_lecture", title: "Cell biology demo 2", url: "https://youtu.be/abc", order: "2" }), actor);
    expect(await listFreeResourcesAdmin()).toMatchObject([{ id, title: "Cell biology demo 2", order: 2, isPublished: false }]);
    await deleteFreeResource(id, actor);
    expect(await FreeResource.countDocuments()).toBe(0);
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run tests/integration/admin-faqs-resources.test.ts`
Expected: FAIL. `Cannot find package '@/lib/admin/content/faqs'`.

- [ ] **Step 3: Implement the services**

`lib/admin/content/faqs.ts`
```ts
import { z } from "zod";
import { writeAudit } from "@/lib/audit/write-audit";
import { connectDB } from "@/lib/db/connect";
import { Faq } from "@/lib/db/models";
import type { Actor } from "../actor";
import { NotFoundError, rethrowDuplicate } from "../errors";
import { checkbox, intField, optionalText, requiredText } from "../form-data";

export const faqSchema = z.object({
  question: requiredText("Question", 300),
  answer: requiredText("Answer", 3000),
  category: z.preprocess((v) => (typeof v === "string" && v.trim() ? v : "General"), optionalText(60)),
  order: intField("Order", 0, 9999, 0),
  isPublished: checkbox,
});
export type FaqInput = z.infer<typeof faqSchema>;
export type FaqRow = FaqInput & { id: string };

const DUPLICATE = "This question already exists";
const audit = (actor: Actor, action: string, id: string, meta: Record<string, unknown> = {}) =>
  writeAudit({ actorId: actor.id, actorRole: actor.role, action: `faq.${action}`, targetType: "faq", targetId: id, meta });

export async function listFaqsAdmin(): Promise<FaqRow[]> {
  await connectDB();
  const rows = await Faq.find().sort({ category: 1, order: 1, question: 1 }).lean();
  return rows.map((f) => ({ id: f._id.toString(), question: f.question, answer: f.answer, category: f.category ?? "General", order: f.order ?? 0, isPublished: f.isPublished ?? true }));
}

export async function getFaqAdmin(id: string): Promise<FaqRow | null> {
  return (await listFaqsAdmin()).find((f) => f.id === id) ?? null;
}

export async function createFaq(input: FaqInput, actor: Actor): Promise<string> {
  await connectDB();
  try {
    const doc = await Faq.create(input);
    await audit(actor, "created", doc._id.toString());
    return doc._id.toString();
  } catch (err) {
    rethrowDuplicate(err, "question", DUPLICATE);
  }
}

export async function updateFaq(id: string, input: FaqInput, actor: Actor): Promise<void> {
  await connectDB();
  try {
    const res = await Faq.updateOne({ _id: id }, { $set: input });
    if (res.matchedCount === 0) throw new NotFoundError("This FAQ");
  } catch (err) {
    if (err instanceof NotFoundError) throw err;
    rethrowDuplicate(err, "question", DUPLICATE);
  }
  await audit(actor, "updated", id);
}

export async function deleteFaq(id: string, actor: Actor): Promise<void> {
  await connectDB();
  const res = await Faq.deleteOne({ _id: id });
  if (res.deletedCount === 0) throw new NotFoundError("This FAQ");
  await audit(actor, "deleted", id);
}
```

`lib/admin/content/free-resources.ts`
```ts
import { z } from "zod";
import { writeAudit } from "@/lib/audit/write-audit";
import { connectDB } from "@/lib/db/connect";
import { FREE_RESOURCE_TYPES, FreeResource } from "@/lib/db/models";
import type { FreeResourceType } from "@/lib/content/types";
import type { Actor } from "../actor";
import { NotFoundError } from "../errors";
import { checkbox, intField, linkField, optionalText, requiredText } from "../form-data";

export const freeResourceSchema = z.object({
  type: z.enum(FREE_RESOURCE_TYPES, { error: "Choose a type" }),
  title: requiredText("Title", 160),
  description: optionalText(500),
  url: linkField("Link", true),
  order: intField("Order", 0, 9999, 0),
  isPublished: checkbox,
});
export type FreeResourceInput = z.infer<typeof freeResourceSchema>;
export type FreeResourceRow = FreeResourceInput & { id: string; type: FreeResourceType };

const audit = (actor: Actor, action: string, id: string, meta: Record<string, unknown> = {}) =>
  writeAudit({ actorId: actor.id, actorRole: actor.role, action: `free_resource.${action}`, targetType: "free_resource", targetId: id, meta });

export async function listFreeResourcesAdmin(): Promise<FreeResourceRow[]> {
  await connectDB();
  const rows = await FreeResource.find().sort({ type: 1, order: 1, createdAt: -1 }).lean();
  return rows.map((r) => ({ id: r._id.toString(), type: r.type as FreeResourceType, title: r.title, description: r.description ?? "", url: r.url, order: r.order ?? 0, isPublished: r.isPublished ?? true }));
}

export async function getFreeResourceAdmin(id: string): Promise<FreeResourceRow | null> {
  return (await listFreeResourcesAdmin()).find((r) => r.id === id) ?? null;
}

export async function createFreeResource(input: FreeResourceInput, actor: Actor): Promise<string> {
  await connectDB();
  const doc = await FreeResource.create(input);
  await audit(actor, "created", doc._id.toString(), { title: input.title });
  return doc._id.toString();
}

export async function updateFreeResource(id: string, input: FreeResourceInput, actor: Actor): Promise<void> {
  await connectDB();
  const res = await FreeResource.updateOne({ _id: id }, { $set: input });
  if (res.matchedCount === 0) throw new NotFoundError("This resource");
  await audit(actor, "updated", id, { title: input.title });
}

export async function deleteFreeResource(id: string, actor: Actor): Promise<void> {
  await connectDB();
  const res = await FreeResource.deleteOne({ _id: id });
  if (res.deletedCount === 0) throw new NotFoundError("This resource");
  await audit(actor, "deleted", id);
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/integration/admin-faqs-resources.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Actions, forms and pages**

`app/admin/website/faqs/actions.ts`
```ts
"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { adminActor } from "@/lib/admin/actor";
import { createFaq, deleteFaq, faqSchema, updateFaq } from "@/lib/admin/content/faqs";
import { formValues, invalid, toFormError, type AdminFormState } from "@/lib/admin/form-data";
import { CACHE_TAGS } from "@/lib/content/cache-tags";

export async function saveFaq(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const parsed = faqSchema.safeParse(formValues(fd));
  if (!parsed.success) return invalid(parsed.error);
  const id = String(fd.get("id") ?? "");
  try {
    if (id) await updateFaq(id, parsed.data, actor);
    else await createFaq(parsed.data, actor);
  } catch (err) {
    return toFormError(err);
  }
  updateTag(CACHE_TAGS.resources);
  redirect(`/admin/website/faqs?done=${id ? "saved" : "created"}`);
}

export async function removeFaq(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  try {
    await deleteFaq(String(fd.get("id")), actor);
  } catch (err) {
    return toFormError(err);
  }
  updateTag(CACHE_TAGS.resources);
  redirect("/admin/website/faqs?done=deleted");
}
```

`app/admin/website/free-resources/actions.ts`
```ts
"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { adminActor } from "@/lib/admin/actor";
import { createFreeResource, deleteFreeResource, freeResourceSchema, updateFreeResource } from "@/lib/admin/content/free-resources";
import { formValues, invalid, toFormError, type AdminFormState } from "@/lib/admin/form-data";
import { CACHE_TAGS } from "@/lib/content/cache-tags";

export async function saveFreeResource(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const parsed = freeResourceSchema.safeParse(formValues(fd));
  if (!parsed.success) return invalid(parsed.error);
  const id = String(fd.get("id") ?? "");
  try {
    if (id) await updateFreeResource(id, parsed.data, actor);
    else await createFreeResource(parsed.data, actor);
  } catch (err) {
    return toFormError(err);
  }
  updateTag(CACHE_TAGS.resources);
  redirect(`/admin/website/free-resources?done=${id ? "saved" : "created"}`);
}

export async function removeFreeResource(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  try {
    await deleteFreeResource(String(fd.get("id")), actor);
  } catch (err) {
    return toFormError(err);
  }
  updateTag(CACHE_TAGS.resources);
  redirect("/admin/website/free-resources?done=deleted");
}
```

`components/admin/content/faq-form.tsx`
```tsx
"use client";

import { saveFaq } from "@/app/admin/website/faqs/actions";
import { CheckboxField, NumberField, TextArea, TextField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import type { FaqRow } from "@/lib/admin/content/faqs";

export function FaqForm({ initial }: { initial?: FaqRow }) {
  const { state, pending, fe, formProps } = useAdminAction(saveFaq);
  return (
    <form {...formProps} className="grid max-w-2xl gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:p-6">
      <FormAlert state={state} />
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <TextField name="question" label="Question" defaultValue={initial?.question} required error={fe.question} />
      <TextArea name="answer" label="Answer" defaultValue={initial?.answer} rows={5} required error={fe.answer} />
      <TextField name="category" label="Category" defaultValue={initial?.category ?? "General"} error={fe.category} hint='Questions are grouped by category, e.g. "Courses", "Payments".' />
      <NumberField name="order" label="Display order" defaultValue={initial?.order ?? 0} min={0} max={9999} error={fe.order} />
      <CheckboxField name="isPublished" label="Published (visible on the website)" defaultChecked={initial?.isPublished ?? true} />
      <div><SubmitButton pending={pending}>{initial ? "Save changes" : "Add FAQ"}</SubmitButton></div>
    </form>
  );
}
```

`components/admin/content/free-resource-form.tsx`
```tsx
"use client";

import { saveFreeResource } from "@/app/admin/website/free-resources/actions";
import { CheckboxField, NumberField, SelectField, TextArea, TextField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { FREE_RESOURCE_LABELS } from "@/components/features/public/free-resource-card";
import type { FreeResourceRow } from "@/lib/admin/content/free-resources";
import type { FreeResourceType } from "@/lib/content/types";

const TYPES = Object.entries(FREE_RESOURCE_LABELS).map(([value, label]) => ({ value, label }));

export function FreeResourceForm({ initial }: { initial?: FreeResourceRow }) {
  const { state, pending, fe, formProps } = useAdminAction(saveFreeResource);
  return (
    <form {...formProps} className="grid max-w-2xl gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:p-6">
      <FormAlert state={state} />
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <SelectField name="type" label="Type" options={TYPES} defaultValue={initial?.type as FreeResourceType | undefined} required error={fe.type} />
      <TextField name="title" label="Title" defaultValue={initial?.title} required error={fe.title} />
      <TextArea name="description" label="Short description" defaultValue={initial?.description} rows={3} error={fe.description} />
      <TextField name="url" label="Link" defaultValue={initial?.url} required error={fe.url} hint="A YouTube or Google Drive link (https://…), or a page path such as /test-series." />
      <NumberField name="order" label="Display order" defaultValue={initial?.order ?? 0} min={0} max={9999} error={fe.order} />
      <CheckboxField name="isPublished" label="Published (visible on the website)" defaultChecked={initial?.isPublished ?? true} />
      <div><SubmitButton pending={pending}>{initial ? "Save changes" : "Add resource"}</SubmitButton></div>
    </form>
  );
}
```

`app/admin/website/faqs/page.tsx`
```tsx
import Link from "next/link";
import { Plus } from "lucide-react";
import { Flash } from "@/components/admin/flash";
import { PageHeader } from "@/components/admin/page-header";
import { StatusPill, Table, Td, Th } from "@/components/admin/table";
import { ButtonLink } from "@/components/ui/button";
import { listFaqsAdmin } from "@/lib/admin/content/faqs";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function FaqsAdminPage({ searchParams }: PageProps<"/admin/website/faqs">) {
  await requireRole(["admin"], "/admin/website/faqs");
  const rows = await listFaqsAdmin();
  return (
    <>
      <PageHeader
        title="FAQs"
        description="Shown on the FAQ page, grouped by category."
        action={<ButtonLink href="/admin/website/faqs/new"><Plus className="h-4 w-4" aria-hidden /> Add FAQ</ButtonLink>}
      />
      <Flash searchParams={searchParams} />
      <Table caption="FAQs" head={<><Th>Question</Th><Th>Category</Th><Th>Order</Th><Th>Status</Th></>}>
        {rows.map((f) => (
          <tr key={f.id}>
            <Td><Link href={`/admin/website/faqs/${f.id}`} className="font-semibold underline-offset-2 hover:underline">{f.question}</Link></Td>
            <Td className="text-slate-600">{f.category}</Td>
            <Td>{f.order}</Td>
            <Td><StatusPill on={f.isPublished} /></Td>
          </tr>
        ))}
      </Table>
    </>
  );
}
```

`app/admin/website/faqs/new/page.tsx`
```tsx
import { FaqForm } from "@/components/admin/content/faq-form";
import { PageHeader } from "@/components/admin/page-header";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function NewFaqPage() {
  await requireRole(["admin"], "/admin/website/faqs/new");
  return (
    <>
      <PageHeader title="Add FAQ" />
      <FaqForm />
    </>
  );
}
```

`app/admin/website/faqs/[id]/page.tsx`
```tsx
import { notFound } from "next/navigation";
import { removeFaq } from "../actions";
import { FaqForm } from "@/components/admin/content/faq-form";
import { DeleteButton } from "@/components/admin/delete-button";
import { PageHeader } from "@/components/admin/page-header";
import { getFaqAdmin } from "@/lib/admin/content/faqs";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function EditFaqPage({ params }: PageProps<"/admin/website/faqs/[id]">) {
  const { id } = await params;
  await requireRole(["admin"], `/admin/website/faqs/${id}`);
  const f = /^[a-f0-9]{24}$/.test(id) ? await getFaqAdmin(id) : null;
  if (!f) notFound();
  return (
    <>
      <PageHeader title="Edit FAQ" description={f.question} />
      <FaqForm initial={f} />
      <div className="mt-6">
        <DeleteButton action={removeFaq} id={f.id} label="Delete FAQ" confirmText="Delete this FAQ?" />
      </div>
    </>
  );
}
```

`app/admin/website/free-resources/page.tsx`
```tsx
import Link from "next/link";
import { Plus } from "lucide-react";
import { Flash } from "@/components/admin/flash";
import { PageHeader } from "@/components/admin/page-header";
import { StatusPill, Table, Td, Th } from "@/components/admin/table";
import { FREE_RESOURCE_LABELS } from "@/components/features/public/free-resource-card";
import { ButtonLink } from "@/components/ui/button";
import { listFreeResourcesAdmin } from "@/lib/admin/content/free-resources";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function FreeResourcesAdminPage({ searchParams }: PageProps<"/admin/website/free-resources">) {
  await requireRole(["admin"], "/admin/website/free-resources");
  const rows = await listFreeResourcesAdmin();
  return (
    <>
      <PageHeader
        title="Free resources"
        description="Shown on the Free resources page and the homepage; sample tests also appear on Test series."
        action={<ButtonLink href="/admin/website/free-resources/new"><Plus className="h-4 w-4" aria-hidden /> Add resource</ButtonLink>}
      />
      <Flash searchParams={searchParams} />
      <Table caption="Free resources" head={<><Th>Title</Th><Th>Type</Th><Th>Order</Th><Th>Status</Th></>}>
        {rows.map((r) => (
          <tr key={r.id}>
            <Td><Link href={`/admin/website/free-resources/${r.id}`} className="font-semibold underline-offset-2 hover:underline">{r.title}</Link></Td>
            <Td className="text-slate-600">{FREE_RESOURCE_LABELS[r.type]}</Td>
            <Td>{r.order}</Td>
            <Td><StatusPill on={r.isPublished} /></Td>
          </tr>
        ))}
      </Table>
    </>
  );
}
```

`app/admin/website/free-resources/new/page.tsx`
```tsx
import { FreeResourceForm } from "@/components/admin/content/free-resource-form";
import { PageHeader } from "@/components/admin/page-header";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function NewFreeResourcePage() {
  await requireRole(["admin"], "/admin/website/free-resources/new");
  return (
    <>
      <PageHeader title="Add free resource" />
      <FreeResourceForm />
    </>
  );
}
```

`app/admin/website/free-resources/[id]/page.tsx`
```tsx
import { notFound } from "next/navigation";
import { removeFreeResource } from "../actions";
import { FreeResourceForm } from "@/components/admin/content/free-resource-form";
import { DeleteButton } from "@/components/admin/delete-button";
import { PageHeader } from "@/components/admin/page-header";
import { getFreeResourceAdmin } from "@/lib/admin/content/free-resources";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function EditFreeResourcePage({ params }: PageProps<"/admin/website/free-resources/[id]">) {
  const { id } = await params;
  await requireRole(["admin"], `/admin/website/free-resources/${id}`);
  const r = /^[a-f0-9]{24}$/.test(id) ? await getFreeResourceAdmin(id) : null;
  if (!r) notFound();
  return (
    <>
      <PageHeader title={r.title} />
      <FreeResourceForm initial={r} />
      <div className="mt-6">
        <DeleteButton action={removeFreeResource} id={r.id} label="Delete resource" confirmText={`Delete "${r.title}"?`} />
      </div>
    </>
  );
}
```

- [ ] **Step 6: Check in the browser, then commit**

In the browser:
1. Add an FAQ. `/faq` should show it.
2. Unpublish the FAQ. It should be gone from `/faq`.
3. Add a demo lecture with a YouTube link. `/free-resources` should show it.
4. Enter the link `javascript:alert(1)`. It should be refused.

Then `npm run lint && npm run typecheck`, and commit:
```bash
git add lib/admin/content/faqs.ts lib/admin/content/free-resources.ts app/admin/website/faqs app/admin/website/free-resources components/admin/content/faq-form.tsx components/admin/content/free-resource-form.tsx tests/integration/admin-faqs-resources.test.ts
git commit -m "feat(admin): manage FAQs and free resources"
```

---

### Task 5: Announcements and the public notice bar

**Files:**
- Create: `lib/db/models/announcement.ts`, `lib/admin/content/announcements.ts`, `lib/content/announcements.ts`, `components/brand/announcement-bar.tsx`, `app/admin/announcements/{actions.ts,page.tsx,new/page.tsx,[id]/page.tsx}`, `components/admin/content/announcement-form.tsx`, `tests/integration/announcements.test.ts`
- Modify: `lib/db/models/index.ts`, `lib/admin/catalog/batches.ts` (add `batchOptions`), `app/(public)/layout.tsx` (render the bar), `app/admin/page.tsx` (Announcements card)

**Interfaces:**
- Consumes: `istDateTime`, `toDateTimeInput`, `formatDateTime`, `linkField`, `DateTimeField` and `CACHE_TAGS.announcements` (Task 1).
- Produces:
  - `ANNOUNCEMENT_AUDIENCES = ["public", "all_students", "batches"]`
  - `announcementSchema`
  - `type AnnouncementRow = { id; title; body; linkLabel; linkUrl; audience; batchIds: string[]; pinned; publishAt: string; expiresAt: string; state: "scheduled" | "live" | "expired" }`. The two dates are datetime-local strings in India time.
  - `listAnnouncementsAdmin(now?: Date)`, `getAnnouncementAdmin(id)`, `createAnnouncement(input, actor)`, `updateAnnouncement(id, input, actor)`, `deleteAnnouncement(id, actor)`
  - `getPublicAnnouncement(): Promise<{ id; title; linkLabel; linkUrl } | null>`. It is cached and tagged `announcements`. It returns the live public announcement, pinned first and then the newest.
  - `batchOptions(): Promise<{ value; label }[]>`, with labels like "Course title: Batch name"
  - `<AnnouncementBar announcement />`

- [ ] **Step 1: Write the failing integration test**

`tests/integration/announcements.test.ts`
```ts
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { Announcement, AuditLog } from "@/lib/db/models";
import { announcementSchema, createAnnouncement, deleteAnnouncement, listAnnouncementsAdmin, updateAnnouncement } from "@/lib/admin/content/announcements";
import { getPublicAnnouncement } from "@/lib/content/announcements";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const actor = { id: new mongoose.Types.ObjectId().toString(), role: "admin" as const };
const HOUR = 3600_000;
const ist = (d: Date) => new Date(d.getTime() + 330 * 60_000).toISOString().slice(0, 16);
const base = (over: Record<string, unknown> = {}) => ({ title: "Admissions open", body: "", linkLabel: "", linkUrl: "", audience: "public", batches: [], publishAt: ist(new Date(Date.now() - HOUR)), expiresAt: "", ...over });

describe("announcement schema", () => {
  it("validates audience, batches, link pairs and dates", () => {
    expect(announcementSchema.safeParse(base({ audience: "batches" })).success).toBe(false);
    expect(announcementSchema.safeParse(base({ linkUrl: "/courses" })).success).toBe(false);
    expect(announcementSchema.safeParse(base({ linkLabel: "See courses", linkUrl: "javascript:x" })).success).toBe(false);
    expect(announcementSchema.safeParse(base({ expiresAt: base().publishAt })).success).toBe(false);
    expect(announcementSchema.parse(base({ linkLabel: "See courses", linkUrl: "/courses", pinned: "on" }))).toMatchObject({ pinned: true, audience: "public" });
  });
});

describe("announcements", () => {
  it("picks the live public announcement, pinned first, and reports states", async () => {
    const now = Date.now();
    await createAnnouncement(announcementSchema.parse(base({ title: "Old live" , publishAt: ist(new Date(now - 5 * HOUR)) })), actor);
    const pinned = await createAnnouncement(announcementSchema.parse(base({ title: "Pinned", pinned: "on", publishAt: ist(new Date(now - 6 * HOUR)), linkLabel: "Apply", linkUrl: "/register" })), actor);
    await createAnnouncement(announcementSchema.parse(base({ title: "Future", publishAt: ist(new Date(now + 5 * HOUR)) })), actor);
    await createAnnouncement(announcementSchema.parse(base({ title: "Expired", publishAt: ist(new Date(now - 9 * HOUR)), expiresAt: ist(new Date(now - 2 * HOUR)) })), actor);
    await createAnnouncement(announcementSchema.parse(base({ title: "Students only", audience: "all_students", pinned: "on" })), actor);

    expect(await getPublicAnnouncement()).toEqual({ id: pinned, title: "Pinned", linkLabel: "Apply", linkUrl: "/register" });
    const states = Object.fromEntries((await listAnnouncementsAdmin()).map((a) => [a.title, a.state]));
    expect(states).toEqual({ "Old live": "live", Pinned: "live", Future: "scheduled", Expired: "expired", "Students only": "live" });

    await updateAnnouncement(pinned, announcementSchema.parse(base({ title: "Pinned", publishAt: ist(new Date(now - 6 * HOUR)) })), actor);
    expect((await getPublicAnnouncement())?.title).toBe("Old live");
    await deleteAnnouncement(pinned, actor);
    expect(await Announcement.countDocuments()).toBe(4);
    expect(await AuditLog.countDocuments({ targetType: "announcement" })).toBe(7);
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run tests/integration/announcements.test.ts`
Expected: FAIL. `Cannot find package '@/lib/admin/content/announcements'`.

- [ ] **Step 3: Implement the model and services**

`lib/db/models/announcement.ts`
```ts
import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

export const ANNOUNCEMENT_AUDIENCES = ["public", "all_students", "batches"] as const;

const schema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    body: { type: String, default: "" },
    linkLabel: { type: String, default: "" },
    linkUrl: { type: String, default: "" },
    audience: { type: String, enum: ANNOUNCEMENT_AUDIENCES, required: true },
    batches: [{ type: Schema.Types.ObjectId, ref: "Batch" }],
    pinned: { type: Boolean, default: false },
    publishAt: { type: Date, required: true },
    expiresAt: { type: Date, default: null },
    createdBy: { type: Schema.Types.ObjectId, default: null },
  },
  { timestamps: true },
);
schema.index({ audience: 1, publishAt: -1 });

export type AnnouncementDoc = InferSchemaType<typeof schema>;
export const Announcement: Model<AnnouncementDoc> =
  (models.Announcement as Model<AnnouncementDoc>) ?? model<AnnouncementDoc>("Announcement", schema);
```
Add `export * from "./announcement";` to the models index.

`lib/admin/content/announcements.ts`
```ts
import mongoose from "mongoose";
import { z } from "zod";
import { writeAudit } from "@/lib/audit/write-audit";
import { connectDB } from "@/lib/db/connect";
import { Announcement, ANNOUNCEMENT_AUDIENCES } from "@/lib/db/models";
import type { Actor } from "../actor";
import { istDateTime, toDateTimeInput } from "../dates";
import { NotFoundError } from "../errors";
import { checkbox, linkField, objectIdList, optionalText, requiredText } from "../form-data";

const dateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Choose a date and time");

export const announcementSchema = z
  .object({
    title: requiredText("Title", 120),
    body: optionalText(1000),
    linkLabel: optionalText(40),
    linkUrl: linkField("Link", false),
    audience: z.enum(ANNOUNCEMENT_AUDIENCES, { error: "Choose who sees this" }),
    batches: objectIdList,
    pinned: checkbox,
    publishAt: dateTime,
    expiresAt: z.preprocess((v) => (typeof v === "string" ? v : ""), z.union([z.literal(""), dateTime])),
  })
  .superRefine((v, ctx) => {
    if (v.audience === "batches" && v.batches.length === 0) ctx.addIssue({ code: "custom", path: ["batches"], message: "Choose at least one batch" });
    if (Boolean(v.linkLabel) !== Boolean(v.linkUrl)) {
      ctx.addIssue({ code: "custom", path: [v.linkLabel ? "linkUrl" : "linkLabel"], message: "Fill in both the link text and the link, or neither" });
    }
    if (v.expiresAt && v.expiresAt <= v.publishAt) ctx.addIssue({ code: "custom", path: ["expiresAt"], message: "End time must be after the start time" });
  });
export type AnnouncementInput = z.infer<typeof announcementSchema>;

export type AnnouncementRow = {
  id: string; title: string; body: string; linkLabel: string; linkUrl: string; audience: (typeof ANNOUNCEMENT_AUDIENCES)[number];
  batchIds: string[]; pinned: boolean; publishAt: string; expiresAt: string; state: "scheduled" | "live" | "expired";
};

const audit = (actor: Actor, action: string, id: string, meta: Record<string, unknown> = {}) =>
  writeAudit({ actorId: actor.id, actorRole: actor.role, action: `announcement.${action}`, targetType: "announcement", targetId: id, meta });

const toDoc = (input: AnnouncementInput) => ({
  title: input.title,
  body: input.body,
  linkLabel: input.linkLabel,
  linkUrl: input.linkUrl,
  audience: input.audience,
  batches: input.audience === "batches" ? input.batches.map((b) => new mongoose.Types.ObjectId(b)) : [],
  pinned: input.pinned,
  publishAt: istDateTime(input.publishAt),
  expiresAt: input.expiresAt ? istDateTime(input.expiresAt) : null,
});

export async function listAnnouncementsAdmin(now = new Date()): Promise<AnnouncementRow[]> {
  await connectDB();
  const rows = await Announcement.find().sort({ pinned: -1, publishAt: -1 }).lean();
  return rows.map((a) => ({
    id: a._id.toString(),
    title: a.title,
    body: a.body ?? "",
    linkLabel: a.linkLabel ?? "",
    linkUrl: a.linkUrl ?? "",
    audience: a.audience as AnnouncementRow["audience"],
    batchIds: (a.batches ?? []).map(String),
    pinned: a.pinned ?? false,
    publishAt: toDateTimeInput(a.publishAt),
    expiresAt: toDateTimeInput(a.expiresAt),
    state: a.publishAt > now ? "scheduled" : a.expiresAt && a.expiresAt <= now ? "expired" : "live",
  }));
}

export async function getAnnouncementAdmin(id: string): Promise<AnnouncementRow | null> {
  return (await listAnnouncementsAdmin()).find((a) => a.id === id) ?? null;
}

export async function createAnnouncement(input: AnnouncementInput, actor: Actor): Promise<string> {
  await connectDB();
  const doc = await Announcement.create({ ...toDoc(input), createdBy: new mongoose.Types.ObjectId(actor.id) });
  await audit(actor, "created", doc._id.toString(), { title: input.title, audience: input.audience });
  return doc._id.toString();
}

export async function updateAnnouncement(id: string, input: AnnouncementInput, actor: Actor): Promise<void> {
  await connectDB();
  const res = await Announcement.updateOne({ _id: id }, { $set: toDoc(input) });
  if (res.matchedCount === 0) throw new NotFoundError("This announcement");
  await audit(actor, "updated", id, { title: input.title, audience: input.audience });
}

export async function deleteAnnouncement(id: string, actor: Actor): Promise<void> {
  await connectDB();
  const res = await Announcement.deleteOne({ _id: id });
  if (res.deletedCount === 0) throw new NotFoundError("This announcement");
  await audit(actor, "deleted", id);
}
```

`lib/content/announcements.ts`
```ts
import { cacheLife, cacheTag } from "next/cache";
import { connectDB } from "@/lib/db/connect";
import { Announcement } from "@/lib/db/models";
import { CACHE_TAGS } from "./cache-tags";

export type PublicAnnouncement = { id: string; title: string; linkLabel: string; linkUrl: string };

/**
 * The announcement for the public notice bar. Edits refresh it immediately (updateTag); scheduled start and end
 * times take effect within about a minute, because the cached result is refreshed every 60 seconds.
 */
export async function getPublicAnnouncement(): Promise<PublicAnnouncement | null> {
  "use cache";
  cacheLife({ stale: 60, revalidate: 60, expire: 3600 });
  cacheTag(CACHE_TAGS.announcements);
  await connectDB();
  const now = new Date();
  const a = await Announcement.findOne({
    audience: "public",
    publishAt: { $lte: now },
    $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
  })
    .sort({ pinned: -1, publishAt: -1 })
    .lean();
  return a ? { id: a._id.toString(), title: a.title, linkLabel: a.linkLabel ?? "", linkUrl: a.linkUrl ?? "" } : null;
}
```

Append to `lib/admin/catalog/batches.ts`:
```ts
/** Every batch with its course, for pickers such as announcement audiences. */
export async function batchOptions(): Promise<{ value: string; label: string }[]> {
  await connectDB();
  const [batches, courses] = await Promise.all([Batch.find().sort({ startDate: -1 }).lean(), Course.find({}, { title: 1 }).lean()]);
  const title = new Map(courses.map((c) => [c._id.toString(), c.title]));
  return batches.map((b) => ({ value: b._id.toString(), label: `${title.get(b.course.toString()) ?? "Course"}: ${b.name}` }));
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/integration/announcements.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: The public notice bar**

`components/brand/announcement-bar.tsx`
```tsx
import Link from "next/link";
import { ArrowRight, Megaphone } from "lucide-react";
import type { PublicAnnouncement } from "@/lib/content/announcements";

export function AnnouncementBar({ announcement }: { announcement: PublicAnnouncement }) {
  const external = /^https?:\/\//i.test(announcement.linkUrl);
  return (
    <div data-surface="dark" className="bg-navy-950 text-white">
      <p className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 py-2 text-center text-sm">
        <Megaphone className="h-4 w-4 shrink-0 text-gold-300" aria-hidden />
        <span className="font-medium">{announcement.title}</span>
        {announcement.linkUrl && (
          <Link
            href={announcement.linkUrl}
            {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
            className="inline-flex min-h-11 items-center gap-1 font-semibold text-gold-300 underline-offset-2 hover:underline sm:min-h-0"
          >
            {announcement.linkLabel} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        )}
      </p>
    </div>
  );
}
```

In `app/(public)/layout.tsx`, add `getPublicAnnouncement()` to the `Promise.all` and render the bar above the header:
```tsx
const [categories, contact, social, whatsapp, announcement] = await Promise.all([
  listExamCategories(),
  getSiteContent("contact"),
  getSiteContent("social"),
  getSiteContent("whatsapp"),
  getPublicAnnouncement(),
]);
// …
<MotionProvider>
  {announcement && <AnnouncementBar announcement={announcement} />}
  <Header />
```
The header is `sticky top-0`, so the bar scrolls away while the header stays fixed.

- [ ] **Step 6: Admin actions, form and pages**

`app/admin/announcements/actions.ts`
```ts
"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { adminActor } from "@/lib/admin/actor";
import { announcementSchema, createAnnouncement, deleteAnnouncement, updateAnnouncement } from "@/lib/admin/content/announcements";
import { formValues, invalid, toFormError, type AdminFormState } from "@/lib/admin/form-data";
import { CACHE_TAGS } from "@/lib/content/cache-tags";

export async function saveAnnouncement(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const parsed = announcementSchema.safeParse(formValues(fd, ["batches"]));
  if (!parsed.success) return invalid(parsed.error);
  const id = String(fd.get("id") ?? "");
  try {
    if (id) await updateAnnouncement(id, parsed.data, actor);
    else await createAnnouncement(parsed.data, actor);
  } catch (err) {
    return toFormError(err);
  }
  updateTag(CACHE_TAGS.announcements);
  redirect(`/admin/announcements?done=${id ? "saved" : "created"}`);
}

export async function removeAnnouncement(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  try {
    await deleteAnnouncement(String(fd.get("id")), actor);
  } catch (err) {
    return toFormError(err);
  }
  updateTag(CACHE_TAGS.announcements);
  redirect("/admin/announcements?done=deleted");
}
```

`components/admin/content/announcement-form.tsx`
```tsx
"use client";

import { useState } from "react";
import { saveAnnouncement } from "@/app/admin/announcements/actions";
import { CheckboxField, CheckboxGroup, DateTimeField, SelectField, TextArea, TextField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import type { AnnouncementRow } from "@/lib/admin/content/announcements";

const AUDIENCES = [
  { value: "public", label: "Everyone (website notice bar)" },
  { value: "all_students", label: "All students (dashboards, from step 5)" },
  { value: "batches", label: "Chosen batches (dashboards, from step 5)" },
];

export function AnnouncementForm({ initial, batches, defaultPublishAt }: { initial?: AnnouncementRow; batches: { value: string; label: string }[]; defaultPublishAt: string }) {
  const { state, pending, fe, formProps } = useAdminAction(saveAnnouncement);
  const [audience, setAudience] = useState(initial?.audience ?? "public");
  return (
    <form {...formProps} className="grid max-w-3xl gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:grid-cols-2 sm:p-6">
      <div className="sm:col-span-2"><FormAlert state={state} /></div>
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <TextField className="sm:col-span-2" name="title" label="Title" defaultValue={initial?.title} required error={fe.title} hint="Keep it short: this is the line shown in the notice bar." />
      <TextArea className="sm:col-span-2" name="body" label="Details (optional)" defaultValue={initial?.body} rows={3} error={fe.body} hint="Shown on student dashboards from step 5." />
      <TextField name="linkLabel" label="Link text (optional)" defaultValue={initial?.linkLabel} error={fe.linkLabel} hint='e.g. "See courses"' />
      <TextField name="linkUrl" label="Link (optional)" defaultValue={initial?.linkUrl} error={fe.linkUrl} hint='A page path such as "/courses", or an https:// link.' />
      <div className="sm:col-span-2" onChange={(e) => { const t = e.target as HTMLSelectElement; if (t.name === "audience") setAudience(t.value as typeof audience); }}>
        <SelectField name="audience" label="Who sees this" options={AUDIENCES} defaultValue={initial?.audience ?? "public"} required error={fe.audience} />
      </div>
      {audience === "batches" && (
        <div className="sm:col-span-2"><CheckboxGroup name="batches" legend="Batches" options={batches} defaultValues={initial?.batchIds} error={fe.batches} /></div>
      )}
      <DateTimeField name="publishAt" label="Show from" defaultValue={initial?.publishAt ?? defaultPublishAt} required error={fe.publishAt} hint="India time." />
      <DateTimeField name="expiresAt" label="Show until (optional)" defaultValue={initial?.expiresAt} error={fe.expiresAt} hint="Leave blank to keep showing it." />
      <div className="sm:col-span-2"><CheckboxField name="pinned" label="Pinned (shown before newer announcements)" defaultChecked={initial?.pinned} /></div>
      <div className="sm:col-span-2"><SubmitButton pending={pending}>{initial ? "Save changes" : "Create announcement"}</SubmitButton></div>
    </form>
  );
}
```

`app/admin/announcements/page.tsx`
```tsx
import Link from "next/link";
import { Plus } from "lucide-react";
import { Flash } from "@/components/admin/flash";
import { PageHeader } from "@/components/admin/page-header";
import { Table, Td, Th } from "@/components/admin/table";
import { ButtonLink } from "@/components/ui/button";
import { listAnnouncementsAdmin, type AnnouncementRow } from "@/lib/admin/content/announcements";
import { requireRole } from "@/lib/auth/session";
import { cn } from "@/lib/utils";

export const instant = false;

const AUDIENCE: Record<AnnouncementRow["audience"], string> = { public: "Website", all_students: "All students", batches: "Chosen batches" };
const STATE: Record<AnnouncementRow["state"], { label: string; className: string }> = {
  live: { label: "Showing", className: "bg-emerald-50 text-emerald-800" },
  scheduled: { label: "Scheduled", className: "bg-gold-50 text-gold-800" },
  expired: { label: "Ended", className: "bg-slate-100 text-slate-700" },
};

export default async function AnnouncementsPage({ searchParams }: PageProps<"/admin/announcements">) {
  await requireRole(["admin"], "/admin/announcements");
  const rows = await listAnnouncementsAdmin();
  return (
    <>
      <PageHeader
        title="Announcements"
        description="The newest showing website announcement (pinned first) appears in the bar at the top of every public page."
        action={<ButtonLink href="/admin/announcements/new"><Plus className="h-4 w-4" aria-hidden /> New announcement</ButtonLink>}
      />
      <Flash searchParams={searchParams} />
      <Table caption="Announcements" head={<><Th>Title</Th><Th>Audience</Th><Th>From</Th><Th>Status</Th></>}>
        {rows.map((a) => (
          <tr key={a.id}>
            <Td>
              <Link href={`/admin/announcements/${a.id}`} className="font-semibold underline-offset-2 hover:underline">{a.title}</Link>
              {a.pinned && <span className="ml-2 text-xs font-bold uppercase tracking-wider text-gold-700">Pinned</span>}
            </Td>
            <Td className="text-slate-600">{AUDIENCE[a.audience]}</Td>
            <Td className="whitespace-nowrap text-slate-600">{a.publishAt.replace("T", " ")}</Td>
            <Td><span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold", STATE[a.state].className)}>{STATE[a.state].label}</span></Td>
          </tr>
        ))}
      </Table>
    </>
  );
}
```
Check the contrast of `text-gold-800` on `bg-gold-50` in the browser. If the gold scale has no 800 shade, use `text-gold-700` (5.36:1 on white).

`app/admin/announcements/new/page.tsx`
```tsx
import { AnnouncementForm } from "@/components/admin/content/announcement-form";
import { PageHeader } from "@/components/admin/page-header";
import { batchOptions } from "@/lib/admin/catalog/batches";
import { toDateTimeInput } from "@/lib/admin/dates";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function NewAnnouncementPage() {
  await requireRole(["admin"], "/admin/announcements/new");
  return (
    <>
      <PageHeader title="New announcement" />
      <AnnouncementForm batches={await batchOptions()} defaultPublishAt={toDateTimeInput(new Date())} />
    </>
  );
}
```

`app/admin/announcements/[id]/page.tsx`
```tsx
import { notFound } from "next/navigation";
import { removeAnnouncement } from "../actions";
import { AnnouncementForm } from "@/components/admin/content/announcement-form";
import { DeleteButton } from "@/components/admin/delete-button";
import { PageHeader } from "@/components/admin/page-header";
import { batchOptions } from "@/lib/admin/catalog/batches";
import { getAnnouncementAdmin } from "@/lib/admin/content/announcements";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function EditAnnouncementPage({ params }: PageProps<"/admin/announcements/[id]">) {
  const { id } = await params;
  await requireRole(["admin"], `/admin/announcements/${id}`);
  const a = /^[a-f0-9]{24}$/.test(id) ? await getAnnouncementAdmin(id) : null;
  if (!a) notFound();
  return (
    <>
      <PageHeader title={a.title} />
      <AnnouncementForm initial={a} batches={await batchOptions()} defaultPublishAt={a.publishAt} />
      <div className="mt-6">
        <DeleteButton action={removeAnnouncement} id={a.id} label="Delete announcement" confirmText={`Delete "${a.title}"?`} />
      </div>
    </>
  );
}
```

Add the Announcements card to `app/admin/page.tsx` (from Task 1 Step 5), and import `Megaphone` from lucide-react.

- [ ] **Step 7: Check in the browser, then commit**

In the browser:
1. Create a website announcement with the link "/courses". The bar should appear on `/`, `/courses` and `/about`. On a 375px screen it should wrap without overflowing.
2. Set "Show from" to tomorrow. The bar should disappear and the list should say "Scheduled".
3. Delete the announcement. The bar should be gone.

Then `npm run lint && npm run typecheck`, and commit:
```bash
git add lib/db/models lib/admin/content/announcements.ts lib/content/announcements.ts lib/admin/catalog/batches.ts components/brand/announcement-bar.tsx "app/(public)/layout.tsx" app/admin/announcements app/admin/page.tsx components/admin/content/announcement-form.tsx tests/integration/announcements.test.ts
git commit -m "feat(admin): announcements with a public notice bar"
```

---

### Task 6: Enquiries inbox

**Files:**
- Create: `lib/admin/content/enquiries.ts`, `app/admin/enquiries/actions.ts`, `app/admin/enquiries/page.tsx`, `components/admin/content/enquiry-card.tsx`, `tests/integration/admin-enquiries.test.ts`
- Modify: `lib/db/models/enquiry.ts` (add `adminNote`), `lib/enquiries/create-enquiry.ts` (configurable rate limit), `app/admin/page.tsx` (show the new-enquiry count), `scripts/e2e-server.ts` (`ENQUIRY_IP_HOURLY_LIMIT`)

**Interfaces:**
- Consumes: `ENQUIRY_PURPOSE_LABELS`, `buildWhatsAppLink`, `formatDateTime`.
- Produces:
  - `ENQUIRY_STATUSES = ["new", "contacted", "closed"]`
  - `type EnquiryRow = { id; name; mobile; email: string | null; purpose; message; source; status; adminNote; createdAt: string }`
  - `listEnquiriesAdmin({ status, page }): Promise<{ rows: EnquiryRow[]; total: number; counts: Record<Status, number>; pageSize: number }>`
  - `updateEnquiry(id, { status, adminNote }, actor)`
  - `enquiryUpdateSchema`
  - `countNewEnquiries(): Promise<number>`

- [ ] **Step 1: Write the failing integration test**

`tests/integration/admin-enquiries.test.ts`
```ts
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { AuditLog, Enquiry } from "@/lib/db/models";
import { countNewEnquiries, enquiryUpdateSchema, listEnquiriesAdmin, updateEnquiry } from "@/lib/admin/content/enquiries";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const actor = { id: new mongoose.Types.ObjectId().toString(), role: "admin" as const };

describe("enquiries inbox", () => {
  it("lists newest first per status with counts and pages", async () => {
    for (let i = 0; i < 27; i++) await Enquiry.create({ name: `Student ${i}`, mobile: "9876543210", purpose: "course", createdAt: new Date(Date.UTC(2027, 0, 1, 0, i)) });
    await Enquiry.create({ name: "Done", mobile: "9876543210", purpose: "general", status: "closed" });
    const first = await listEnquiriesAdmin({ status: "new", page: 1 });
    expect(first).toMatchObject({ total: 27, counts: { new: 27, contacted: 0, closed: 1 }, pageSize: 25 });
    expect(first.rows[0].name).toBe("Student 26");
    expect((await listEnquiriesAdmin({ status: "new", page: 2 })).rows).toHaveLength(2);
    expect(await countNewEnquiries()).toBe(27);
  });

  it("updates status and note with an audit entry", async () => {
    const e = await Enquiry.create({ name: "Simran", mobile: "9876543210", purpose: "admission" });
    await updateEnquiry(e._id.toString(), enquiryUpdateSchema.parse({ status: "contacted", adminNote: "Called, will visit Monday" }), actor);
    expect(await Enquiry.findById(e._id).lean()).toMatchObject({ status: "contacted", adminNote: "Called, will visit Monday" });
    expect(await AuditLog.countDocuments({ action: "enquiry.updated" })).toBe(1);
    expect(enquiryUpdateSchema.safeParse({ status: "spam" }).success).toBe(false);
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run tests/integration/admin-enquiries.test.ts`
Expected: FAIL. `Cannot find package '@/lib/admin/content/enquiries'`.

- [ ] **Step 3: Implement**

In `lib/db/models/enquiry.ts`, add `adminNote: { type: String, default: "" },` after `status`.

In `lib/enquiries/create-enquiry.ts`, replace the fixed limit of `5`:
```ts
  const limit = Number(process.env.ENQUIRY_IP_HOURLY_LIMIT ?? 5) || 5;
  if (!(await checkRateLimit(`enquiry:${ctx.ip}`, limit, 3600))) return { ok: false, reason: "rate_limited" };
```

In `scripts/e2e-server.ts`, add `ENQUIRY_IP_HOURLY_LIMIT: "100000",` to the child env. All end-to-end runs come from one IP.

`lib/admin/content/enquiries.ts`
```ts
import { z } from "zod";
import { writeAudit } from "@/lib/audit/write-audit";
import { connectDB } from "@/lib/db/connect";
import { Enquiry } from "@/lib/db/models";
import type { EnquiryPurpose } from "@/lib/enquiries/purposes";
import type { Actor } from "../actor";
import { NotFoundError } from "../errors";
import { optionalText } from "../form-data";

export const ENQUIRY_STATUSES = ["new", "contacted", "closed"] as const;
export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number];
const PAGE_SIZE = 25;

export const enquiryUpdateSchema = z.object({
  status: z.enum(ENQUIRY_STATUSES, { error: "Choose a status" }),
  adminNote: optionalText(1000),
});

export type EnquiryRow = {
  id: string; name: string; mobile: string; email: string | null; purpose: EnquiryPurpose; message: string;
  source: string; status: EnquiryStatus; adminNote: string; createdAt: string;
};

export async function listEnquiriesAdmin(opts: { status: EnquiryStatus | "all"; page: number }) {
  await connectDB();
  const filter = opts.status === "all" ? {} : { status: opts.status };
  const page = Math.max(1, Math.floor(opts.page) || 1);
  const [rows, total, grouped] = await Promise.all([
    Enquiry.find(filter).sort({ createdAt: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).lean(),
    Enquiry.countDocuments(filter),
    Enquiry.aggregate<{ _id: EnquiryStatus; n: number }>([{ $group: { _id: "$status", n: { $sum: 1 } } }]),
  ]);
  const counts = Object.fromEntries(ENQUIRY_STATUSES.map((s) => [s, grouped.find((g) => g._id === s)?.n ?? 0])) as Record<EnquiryStatus, number>;
  return {
    rows: rows.map((e): EnquiryRow => ({
      id: e._id.toString(),
      name: e.name,
      mobile: e.mobile,
      email: e.email ?? null,
      purpose: e.purpose as EnquiryPurpose,
      message: e.message ?? "",
      source: e.source ?? "contact",
      status: e.status as EnquiryStatus,
      adminNote: e.adminNote ?? "",
      createdAt: (e.createdAt as Date).toISOString(),
    })),
    total,
    counts,
    pageSize: PAGE_SIZE,
  };
}

export async function countNewEnquiries(): Promise<number> {
  await connectDB();
  return Enquiry.countDocuments({ status: "new" });
}

export async function updateEnquiry(id: string, input: z.infer<typeof enquiryUpdateSchema>, actor: Actor): Promise<void> {
  await connectDB();
  const before = await Enquiry.findByIdAndUpdate(id, { $set: input }, { projection: { status: 1 } }).lean();
  if (!before) throw new NotFoundError("This enquiry");
  await writeAudit({
    actorId: actor.id, actorRole: actor.role, action: "enquiry.updated", targetType: "enquiry", targetId: id,
    meta: { status: { from: before.status, to: input.status } },
  });
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run tests/integration/admin-enquiries.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Action, card and page**

`app/admin/enquiries/actions.ts`
```ts
"use server";

import { refresh } from "next/cache";
import { adminActor } from "@/lib/admin/actor";
import { enquiryUpdateSchema, updateEnquiry } from "@/lib/admin/content/enquiries";
import { formValues, invalid, toFormError, type AdminFormState } from "@/lib/admin/form-data";

export async function saveEnquiry(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const actor = await adminActor();
  const parsed = enquiryUpdateSchema.safeParse(formValues(fd));
  if (!parsed.success) return invalid(parsed.error);
  try {
    await updateEnquiry(String(fd.get("id")), parsed.data, actor);
  } catch (err) {
    return toFormError(err);
  }
  refresh();
  return { ok: true, at: Date.now(), message: "Saved." };
}
```

`components/admin/content/enquiry-card.tsx`
```tsx
"use client";

import { Mail, MessageCircle, Phone } from "lucide-react";
import { saveEnquiry } from "@/app/admin/enquiries/actions";
import { SelectField, TextArea } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import type { EnquiryRow } from "@/lib/admin/content/enquiries";
import { ENQUIRY_PURPOSE_LABELS } from "@/lib/enquiries/purposes";
import { formatDateTime } from "@/lib/format";
import { buildWhatsAppLink } from "@/lib/whatsapp";

const STATUS_OPTIONS = [
  { value: "new", label: "New" },
  { value: "contacted", label: "Contacted" },
  { value: "closed", label: "Closed" },
];
const linkClass = "inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-navy-900 hover:bg-navy-50";

export function EnquiryCard({ enquiry: e }: { enquiry: EnquiryRow }) {
  const { state, pending, fe, formProps } = useAdminAction(saveEnquiry);
  return (
    <article className="rounded-2xl border border-navy-100 bg-white p-5" aria-labelledby={`enq-${e.id}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={`enq-${e.id}`} className="text-lg font-bold">{e.name}</h2>
        <p className="text-sm text-slate-600">
          {ENQUIRY_PURPOSE_LABELS[e.purpose]} · <time dateTime={e.createdAt}>{formatDateTime(e.createdAt)}</time>
        </p>
      </div>
      <div className="mt-2 flex flex-wrap gap-1">
        <a href={`tel:${e.mobile.replace(/\s/g, "")}`} className={linkClass}><Phone className="h-4 w-4" aria-hidden /> {e.mobile}</a>
        <a href={buildWhatsAppLink(e.mobile, `Hello ${e.name}, this is Aimers replying to your enquiry.`)} target="_blank" rel="noopener noreferrer" className={linkClass}>
          <MessageCircle className="h-4 w-4" aria-hidden /> WhatsApp
        </a>
        {e.email && <a href={`mailto:${e.email}`} className={linkClass}><Mail className="h-4 w-4" aria-hidden /> {e.email}</a>}
      </div>
      {e.message && <p className="mt-3 whitespace-pre-line rounded-xl bg-navy-50/60 p-3 text-sm text-navy-900">{e.message}</p>}
      <form {...formProps} className="mt-4 grid gap-3 sm:grid-cols-[12rem_1fr_auto] sm:items-end">
        <input type="hidden" name="id" value={e.id} />
        <SelectField name="status" label="Status" options={STATUS_OPTIONS} defaultValue={e.status} error={fe.status} />
        <TextArea name="adminNote" label="Note (only admins see this)" defaultValue={e.adminNote} rows={1} error={fe.adminNote} />
        <SubmitButton pending={pending} size="sm">Save</SubmitButton>
        <div className="sm:col-span-3"><FormAlert state={state} /></div>
      </form>
    </article>
  );
}
```

`app/admin/enquiries/page.tsx`
```tsx
import Link from "next/link";
import { EnquiryCard } from "@/components/admin/content/enquiry-card";
import { PageHeader } from "@/components/admin/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { ENQUIRY_STATUSES, listEnquiriesAdmin, type EnquiryStatus } from "@/lib/admin/content/enquiries";
import { requireRole } from "@/lib/auth/session";
import { cn } from "@/lib/utils";

export const instant = false;

const TABS: { value: EnquiryStatus | "all"; label: string }[] = [
  { value: "new", label: "New" },
  { value: "contacted", label: "Contacted" },
  { value: "closed", label: "Closed" },
  { value: "all", label: "All" },
];

export default async function EnquiriesPage({ searchParams }: PageProps<"/admin/enquiries">) {
  await requireRole(["admin"], "/admin/enquiries");
  const sp = await searchParams;
  const status = (ENQUIRY_STATUSES as readonly string[]).includes(String(sp.status)) || sp.status === "all" ? (sp.status as EnquiryStatus | "all") : "new";
  const page = Number(sp.page ?? 1) || 1;
  const { rows, total, counts, pageSize } = await listEnquiriesAdmin({ status, page });
  const all = counts.new + counts.contacted + counts.closed;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const href = (s: string, p = 1) => `/admin/enquiries?status=${s}${p > 1 ? `&page=${p}` : ""}`;
  return (
    <>
      <PageHeader title="Enquiries" description="Messages sent from the Contact page. Call or WhatsApp the student, then update the status." />
      <nav aria-label="Enquiry status" className="mb-6 flex flex-wrap gap-2">
        {TABS.map((t) => {
          const n = t.value === "all" ? all : counts[t.value];
          const active = t.value === status;
          return (
            <Link
              key={t.value}
              href={href(t.value)}
              aria-current={active ? "page" : undefined}
              className={cn("inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold", active ? "border-navy-900 bg-navy-900 text-white" : "border-navy-200 bg-white text-navy-900 hover:bg-navy-50")}
            >
              {t.label} <span className={cn("rounded-full px-2 text-xs", active ? "bg-white/15" : "bg-navy-50")}>{n}</span>
            </Link>
          );
        })}
      </nav>
      {rows.length === 0 ? (
        <EmptyState title="Nothing here" description={status === "new" ? "No new enquiries. New messages from the Contact page appear here." : "No enquiries with this status."} />
      ) : (
        <div className="grid gap-4">{rows.map((e) => <EnquiryCard key={e.id} enquiry={e} />)}</div>
      )}
      {pages > 1 && (
        <nav aria-label="Pages" className="mt-6 flex items-center justify-between gap-4 text-sm">
          {page > 1 ? <Link href={href(status, page - 1)} className="inline-flex min-h-11 items-center font-semibold text-gold-700">← Newer</Link> : <span />}
          <span className="text-slate-600">Page {page} of {pages}</span>
          {page < pages ? <Link href={href(status, page + 1)} className="inline-flex min-h-11 items-center font-semibold text-gold-700">Older →</Link> : <span />}
        </nav>
      )}
    </>
  );
}
```
When an enquiry's status changes, `refresh()` reloads the page. The enquiry leaves the current tab and the counts update.

Update the Enquiries card in `app/admin/page.tsx` as written in Task 1 Step 5.

- [ ] **Step 6: Check in the browser, then commit**

In the browser:
1. Send an enquiry from `/contact`. It should appear under "New" with the right time.
2. Mark it "Contacted" with a note. It should move to "Contacted", and both counts should update.
3. The admin home card should show the new-enquiry count.
4. The WhatsApp link should open `wa.me/91…`.

Then `npm run lint && npm run typecheck && npm test`, and commit:
```bash
git add lib/db/models/enquiry.ts lib/enquiries/create-enquiry.ts lib/admin/content/enquiries.ts app/admin/enquiries app/admin/page.tsx components/admin/content/enquiry-card.tsx scripts/e2e-server.ts tests/integration/admin-enquiries.test.ts
git commit -m "feat(admin): enquiries inbox with status, notes and quick contact links"
```

---

### Task 7: End-to-end tests, documentation and build check

**Files:**
- Create: `tests/e2e/admin-content.spec.ts`
- Modify: `scripts/e2e-server.ts` (seed `content-admin@example.com`), `README.md`

- [ ] **Step 1: Seed a dedicated admin**

In `scripts/e2e-server.ts`, after the other `seedUser` calls:
```ts
  await seedUser({ email: "content-admin@example.com", name: "Content Admin", role: "admin" }); // used only by admin-content.spec.ts
```

- [ ] **Step 2: Write the spec**

`tests/e2e/admin-content.spec.ts`
```ts
import { expect, test, type Page } from "@playwright/test";
import { latestCode } from "./helpers/outbox";

// See admin-catalogue.spec.ts: role queries with exact names, and wait for each page's h1, because Next keeps
// hidden copies of visited pages in the DOM.

test.describe.configure({ mode: "serial" });

const ADMIN = "content-admin@example.com";
const stamp = Date.now().toString(36);
let page: Page;

const heading = (name: string) => page.getByRole("heading", { level: 1, name, exact: true });
const textbox = (name: string) => page.getByRole("textbox", { name, exact: true });

test.beforeAll(async ({ browser }, info) => {
  test.skip(info.project.name !== "desktop", "desktop only: one shared admin account");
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

test("edit the homepage banner", async () => {
  await page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name: "Website" }).click();
  await expect(heading("Website")).toBeVisible();
  await page.getByRole("link", { name: "Homepage banner" }).click();
  await expect(heading("Homepage banner")).toBeVisible();
  await textbox("Headline").fill(`Crack PAU CET ${stamp}`);
  await textbox("Main button link").fill("javascript:alert(1)");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(textbox("Main button link")).toBeFocused();
  await textbox("Main button link").fill("/courses");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved. The website now shows these changes.")).toBeVisible();

  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(`Crack PAU CET ${stamp}`);
});

test("WhatsApp number is validated and used by the button", async () => {
  await page.goto("/admin/website/sections/whatsapp");
  await expect(heading("WhatsApp")).toBeVisible();
  await textbox("WhatsApp number").fill("12345");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Enter a 10-digit Indian mobile number", { exact: false })).toBeVisible();
  await textbox("WhatsApp number").fill("91234 56780");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved. The website now shows these changes.")).toBeVisible();

  await page.goto("/contact");
  await page.getByRole("button", { name: "Chat on WhatsApp" }).click();
  await expect(page.getByRole("link", { name: /New admission/ })).toHaveAttribute("href", /wa\.me\/919123456780/);
});

test("FAQ appears on the FAQ page and disappears when unpublished", async () => {
  const question = `Is there a demo class ${stamp}?`;
  await page.goto("/admin/website/faqs/new");
  await expect(heading("Add FAQ")).toBeVisible();
  await textbox("Question").fill(question);
  await textbox("Answer").fill("Yes, every Sunday.");
  await page.getByRole("button", { name: "Add FAQ" }).click();
  await expect(page.getByText("Created.")).toBeVisible();
  await page.goto("/faq");
  await expect(page.getByText(question)).toBeVisible();

  await page.goto("/admin/website/faqs");
  await expect(heading("FAQs")).toBeVisible();
  await page.getByRole("link", { name: question }).click();
  await expect(heading("Edit FAQ")).toBeVisible();
  await page.getByRole("checkbox", { name: "Published (visible on the website)" }).uncheck();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  await page.goto("/faq");
  await expect(page.getByText(question)).toHaveCount(0);
});

test("a testimonial cannot be published without consent", async () => {
  await page.goto("/admin/website/testimonials/new");
  await expect(heading("Add testimonial")).toBeVisible();
  await textbox("Student name").fill(`Harpreet ${stamp}`);
  await textbox("Exam").fill("PAU CET");
  await page.getByRole("spinbutton", { name: "Year", exact: true }).fill("2026");
  await textbox("Quote").fill("The mock tests made the real exam feel familiar.");
  await page.getByRole("checkbox", { name: "Ready to publish" }).check();
  await page.getByRole("button", { name: "Add testimonial" }).click();
  await expect(page.getByText("Record the student's (or guardian's) consent before publishing")).toBeVisible();
  await page.getByRole("checkbox", { name: "Consent to publish is recorded" }).check();
  await page.getByRole("button", { name: "Add testimonial" }).click();
  await expect(page.getByText("Created.")).toBeVisible();
});

test("a website announcement shows in the notice bar until deleted", async () => {
  const title = `Admissions open for 2027 ${stamp}`;
  await page.goto("/admin/announcements/new");
  await expect(heading("New announcement")).toBeVisible();
  await textbox("Title").fill(title);
  await textbox("Link text (optional)").fill("See courses");
  await textbox("Link (optional)").fill("/courses");
  await page.getByRole("checkbox", { name: /Pinned/ }).check();
  await page.getByRole("button", { name: "Create announcement" }).click();
  await expect(page.getByText("Created.")).toBeVisible();

  await page.goto("/about");
  await expect(page.getByText(title)).toBeVisible();
  await expect(page.getByRole("link", { name: "See courses" })).toHaveAttribute("href", "/courses");

  await page.goto("/admin/announcements");
  await expect(heading("Announcements")).toBeVisible();
  await page.getByRole("link", { name: title }).click();
  await expect(heading(title)).toBeVisible();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete announcement" }).click();
  await expect(page.getByText("Deleted.")).toBeVisible();
  await page.goto("/about");
  await expect(page.getByText(title)).toHaveCount(0);
});

test("an enquiry from the contact page can be marked contacted", async () => {
  const name = `Simran ${stamp}`;
  await page.goto("/contact");
  await page.getByLabel("Full name").fill(name);
  await page.getByLabel("Mobile number").fill("98765 43210");
  await page.getByLabel("Purpose").selectOption("admission");
  await page.getByRole("button", { name: "Send enquiry" }).click();
  await expect(page.getByText("Thank you", { exact: false })).toBeVisible();

  await page.goto("/admin/enquiries");
  await expect(heading("Enquiries")).toBeVisible();
  const card = page.getByRole("article", { name });
  await expect(card).toBeVisible();
  await card.getByRole("combobox", { name: "Status" }).selectOption("contacted");
  await card.getByRole("textbox", { name: "Note (only admins see this)" }).fill("Called back");
  await card.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("article", { name })).toHaveCount(0);

  await page.getByRole("link", { name: /^Contacted/ }).click();
  await expect(page.getByRole("article", { name })).toBeVisible();
});
```

- [ ] **Step 3: Run everything**

Stop any dev server you started on port 3100. Then run:
```bash
npm run lint && npm run typecheck && npm test && npm run test:e2e
```
Expected: all pass, and the server log has no `[WebServer] Error` lines. Then run the production build against a seeded in-memory database (the same throwaway check as steps 2 and 3a). The build should succeed:
- The public routes stay static (○) or partially prerendered (◐).
- `getPublicAnnouncement` is cached, so the layout keeps prerendering.
- If the build reports "uncached data" in the public layout, check that `getPublicAnnouncement` still begins with `"use cache"`.

- [ ] **Step 4: Document**

Extend the README's "Admin panel" section:
- **Website** (`/admin/website`): the seven text sections; FAQs and free resources (links must be a page path or an `http(s)://` link); testimonials, which need recorded consent before they can be marked ready and are not shown publicly yet.
- **Announcements:** the newest "Everyone" announcement that is showing (pinned first) appears in a bar at the top of every public page. Start and end times use India time and take effect within about a minute. Student and batch audiences reach dashboards in step 5.
- **Enquiries:** the New, Contacted and Closed tabs; notes visible only to admins; tap-to-call and WhatsApp links.

In "Content", state that everything except legal page wording is now edited in `/admin`. Add `ENQUIRY_IP_HOURLY_LIMIT` (default 5) to `.env.example` with a comment.

- [ ] **Step 5: Commit**

```bash
git add tests/e2e/admin-content.spec.ts scripts/e2e-server.ts README.md .env.example
git commit -m "test(admin): end-to-end website content management; document it"
```

---

## Self-review

**Spec coverage** (§6.14 "Website content" and "Enquiries and feedback", §5.4 announcements, §5.6):
- Hero banners, about, vision and mission, why choose, contact and WhatsApp settings: Task 2. Hero banner images are not included; the homepage uses the designed backdrop and the spec's `hero` key has no image field.
- Faculty profiles: done in 3a.
- Testimonials and results, with consent: Task 3. The public display stays off, as you decided earlier.
- Free resources and FAQs: Task 4.
- Announcements: Task 5, with the model fields from §5.4 plus a link and an end time for the bar. Dashboards come in step 5.
- Enquiries (view and change status): Task 6.
- Feedback (`feedback` collection): students give feedback from their dashboards, which start in step 5. The admin feedback view moves to that step.
- The audit log covers every change. Server-side role checks are on every page and action.

**Placeholder scan:** every step has complete code. Task 1 Step 5 depends on Task 2 (the hub imports `SITE_SECTIONS`) and on Tasks 5 and 6 (admin home cards). The plan says explicitly in which task each piece lands.

**Type consistency:**
- `AdminFormState`, `Actor` and `useAdminAction` are unchanged from 3a.
- `SECTION_SCHEMAS[K]` outputs `SiteContentMap[K]`.
- Dates use datetime-local strings in forms and rows, converted through `istDateTime`/`toDateTimeInput`.
- `getPublicAnnouncement` returns `PublicAnnouncement`, which `AnnouncementBar` consumes.
- `EnquiryRow.createdAt` is an ISO string, formatted by `formatDateTime`.
