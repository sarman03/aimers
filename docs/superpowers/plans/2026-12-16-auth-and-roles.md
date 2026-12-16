# Authentication and Roles (Email OTP) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Students can register and log in with a 6-digit code sent to their email. Teachers and admins log in the same way. Each role lands on its own (empty) dashboard, which is protected on the server. Students under 18 need a guardian's email confirmation.

**Architecture:** Better Auth (email-OTP plugin, MongoDB adapter) runs on the same Mongo connection as Mongoose. Automatic sign-up is **disabled**. The only way to create a student is our own registration flow, which validates every field on the server, creates an *unverified* user, and sends a code. Verifying the code marks the email verified and starts the session. Pages read the session through a small data-access layer (`lib/auth/session.ts`) behind `<Suspense>`, as the Next 16 Cache Components guide requires. Server Actions re-check the session themselves.

**Tech Stack:** Next.js 16.5 (App Router, Cache Components), Better Auth 1.7, MongoDB adapter `@better-auth/mongo-adapter`, Mongoose 9, Nodemailer 10 (Gmail SMTP), Zod 4, Vitest 5 + mongodb-memory-server, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-16-aimers-platform-design.md`. See §2 (decisions), §4 (roles), §5.1 (users), §6.2 (registration and login), §8 (security) and §11 step 2.

## Global Constraints

- OTP: 6 digits, valid for 10 minutes, stored hashed, at most 5 wrong tries, at least 60 seconds between resends, at most 10 OTP emails per address per hour, and requests rate-limited by IP address (spec §6.2).
- Session cookie: httpOnly, Secure (in production), SameSite=Lax (spec §8). These are Better Auth's defaults.
- Roles: `student`, `teacher`, `admin`. Every protected page **and** every action checks the role on the server. Hiding things in the interface is never relied on for security (spec §4).
- A suspended user's sessions are revoked, and every request checks the user's `status` (spec §4).
- Under-18 students must give a guardian name and guardian email. The guardian gets a confirmation link and the time of consent is recorded. Until the guardian confirms, the student cannot buy. That gate is enforced in step 4; this step stores the consent and exposes `needsGuardianConsent()` (spec §6.2.5).
- Consent to the terms and privacy policy is recorded at registration (spec §8).
- Email goes through Gmail SMTP with an App Password. Secrets live only in environment variables, never in git (spec §2, §8).
- Do not contact external services in tests. In development and test, emails go to a local "outbox" collection.
- Next.js 16 rules for this repo:
  - Read `node_modules/next/dist/docs/` before using an API.
  - Session reads must sit behind `<Suspense>`. Do not use `"use cache"` around anything that reads cookies or headers.
  - `middleware.ts` is now `proxy.ts`. We deliberately do **not** add a proxy: the data-access layer is the real check, and skipping it saves Netlify invocations.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Decisions made while planning (deviations from the spec, all small)

1. **Collection names:** Better Auth's models are renamed to `users`, `sessions`, `verifications` and `accounts`, to match spec §5.1.
2. **`targetExam`:** stored as the exam category **slug** (a string), not an ObjectId. Slugs are stable and keep Better Auth's field types simple.
3. **Resend gap:** enforced exactly, using per-email timestamps in an `otpThrottles` collection. A fixed-window counter could let two sends through a second apart.
4. **No `proxy.ts`:** see the Global Constraints above.

## File structure

```
lib/email/send.ts                 sendEmail(), emailMode(): Gmail SMTP or dev outbox
lib/email/templates.ts            otpEmail(), guardianConsentEmail()
lib/db/models/dev-email.ts        DevEmail model (dev/test outbox, TTL 1 day)
lib/db/models/otp-throttle.ts     OtpThrottle model
lib/db/models/guardian-consent.ts GuardianConsent model (hashed tokens)
lib/db/models/audit-log.ts        AuditLog model
lib/audit/write-audit.ts          writeAudit()
lib/auth/roles.ts                 ROLES, Role, dashboardPathFor(), safeNextPath()
lib/auth/age.ts                   todayInIndia(), ageOn(), isMinor(), needsGuardianConsent()
lib/auth/otp-throttle.ts          checkOtpSendAllowed()
lib/auth/auth.ts                  createAuth(), getAuth(), Auth type
lib/auth/registration-schema.ts   registrationSchema (Zod), RegistrationInput
lib/auth/flows.ts                 registerStudent(), requestOtp(), verifyOtp()
lib/auth/guardian-consent.ts      requestGuardianConsent(), getConsentRequest(), confirmGuardianConsent(), recordGuardianConsentByAdmin()
lib/auth/session.ts               getCurrentUser(), requireRole()  (server only, uses next/headers)
lib/auth/actions.ts               "use server" actions for the forms and sign-out
app/api/auth/[...all]/route.ts    Better Auth HTTP handler
app/api/dev/outbox/route.ts       latest email for an address (dev/test only, 404 in production)
app/(public)/login/page.tsx       replaces the placeholder
app/(public)/register/page.tsx    replaces the placeholder
app/(public)/guardian-consent/[token]/page.tsx
components/features/auth/*        login form, registration form, code step
components/dashboard/*            DashboardShell, UserMenu, ComingSoonGrid
app/student|teacher|admin/layout.tsx + page.tsx
lib/seed/seed-users.ts            seedUser() for the first admin (and e2e accounts)
```

---

### Task 1: Email sending with a dev outbox

**Files:**
- Create: `lib/db/models/dev-email.ts`, `lib/email/send.ts`, `lib/email/templates.ts`, `app/api/dev/outbox/route.ts`
- Modify: `lib/db/models/index.ts`, `.env.example`
- Test: `tests/integration/email.test.ts`, `tests/unit/email-templates.test.ts`

**Interfaces:**
- Produces: `sendEmail(msg: OutgoingEmail): Promise<void>`, `emailMode(): "smtp" | "outbox"`, `type OutgoingEmail = { to: string; subject: string; text: string; html: string }`, `otpEmail(otp: string): Omit<OutgoingEmail,"to">`, `guardianConsentEmail(args: { guardianName: string; studentName: string; link: string }): Omit<OutgoingEmail,"to">`, `DevEmail` model.

- [ ] **Step 1: Write the failing tests**

`tests/unit/email-templates.test.ts`
```ts
import { describe, expect, it } from "vitest";
import { guardianConsentEmail, otpEmail } from "@/lib/email/templates";

describe("email templates", () => {
  it("puts the code in the text and html and says it lasts 10 minutes", () => {
    const m = otpEmail("123456");
    expect(m.subject).toMatch(/verification code/i);
    expect(m.text).toContain("123456");
    expect(m.html).toContain("123456");
    expect(m.text).toMatch(/10 minutes/);
  });

  it("escapes names in the guardian email", () => {
    const m = guardianConsentEmail({ guardianName: "<b>Mum</b>", studentName: "Ravi & Co", link: "https://x.test/guardian-consent/abc" });
    expect(m.html).not.toContain("<b>Mum</b>");
    expect(m.html).toContain("&lt;b&gt;Mum&lt;/b&gt;");
    expect(m.html).toContain("Ravi &amp; Co");
    expect(m.text).toContain("https://x.test/guardian-consent/abc");
  });
});
```

`tests/integration/email.test.ts`
```ts
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { DevEmail } from "@/lib/db/models";
import { emailMode, sendEmail } from "@/lib/email/send";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

describe("sendEmail", () => {
  it("uses the outbox when SMTP is not configured outside production", async () => {
    delete process.env.SMTP_USER;
    expect(emailMode()).toBe("outbox");
    await sendEmail({ to: "A@Example.com", subject: "Hi", text: "t", html: "<p>t</p>" });
    const saved = await DevEmail.findOne({ to: "a@example.com" }).lean();
    expect(saved?.subject).toBe("Hi");
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run tests/unit/email-templates.test.ts tests/integration/email.test.ts`
Expected: FAIL, because the modules cannot be resolved.

- [ ] **Step 3: Implement**

`lib/db/models/dev-email.ts`
```ts
import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

/** Development/test outbox. Emails land here instead of Gmail when SMTP is not configured. */
const schema = new Schema(
  {
    to: { type: String, required: true, lowercase: true, trim: true, index: true },
    subject: { type: String, required: true },
    text: { type: String, required: true },
    html: { type: String, required: true },
  },
  { timestamps: true },
);
schema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 });

export type DevEmailDoc = InferSchemaType<typeof schema>;
export const DevEmail: Model<DevEmailDoc> = (models.DevEmail as Model<DevEmailDoc>) ?? model<DevEmailDoc>("DevEmail", schema);
```

Append `export * from "./dev-email";` to `lib/db/models/index.ts`.

`lib/email/send.ts`
```ts
import nodemailer, { type Transporter } from "nodemailer";
import { connectDB } from "@/lib/db/connect";
import { DevEmail } from "@/lib/db/models";

export type OutgoingEmail = { to: string; subject: string; text: string; html: string };

/** "smtp" when Gmail credentials are set; "outbox" in development/test; production without SMTP is an error. */
export function emailMode(): "smtp" | "outbox" {
  if (process.env.SMTP_USER && process.env.SMTP_PASS) return "smtp";
  if (process.env.NODE_ENV === "production") {
    throw new Error("SMTP_USER and SMTP_PASS must be set in production.");
  }
  return "outbox";
}

const g = globalThis as unknown as { _aimersMailer?: Transporter };

function transporter(): Transporter {
  g._aimersMailer ??= nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  return g._aimersMailer;
}

export async function sendEmail(msg: OutgoingEmail): Promise<void> {
  const to = msg.to.trim().toLowerCase();
  if (emailMode() === "outbox") {
    await connectDB();
    await DevEmail.create({ ...msg, to });
    console.info(`[dev outbox] to=${to} subject="${msg.subject}"\n${msg.text}`);
    return;
  }
  const from = process.env.EMAIL_FROM || `Aimers <${process.env.SMTP_USER}>`;
  await transporter().sendMail({ from, to, subject: msg.subject, text: msg.text, html: msg.html });
}
```

`lib/email/templates.ts`
```ts
import type { OutgoingEmail } from "./send";

type Template = Omit<OutgoingEmail, "to">;

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function layout(body: string): string {
  return `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;color:#0b1f3a">
<p style="font-size:20px;font-weight:bold;margin:0 0 16px">Aimers <span style="color:#a8851c">by Armaan Sood</span></p>
${body}
<p style="font-size:12px;color:#64748b;margin-top:32px">If you did not expect this email, you can ignore it.</p></div>`;
}

export function otpEmail(otp: string): Template {
  return {
    subject: "Your Aimers verification code",
    text: `Your Aimers verification code is ${otp}. It is valid for 10 minutes. Do not share it with anyone.`,
    html: layout(`<p>Your verification code is</p>
<p style="font-size:32px;font-weight:bold;letter-spacing:6px;margin:8px 0">${escapeHtml(otp)}</p>
<p>It is valid for 10 minutes. Do not share it with anyone.</p>`),
  };
}

export function guardianConsentEmail(args: { guardianName: string; studentName: string; link: string }): Template {
  const g = escapeHtml(args.guardianName);
  const s = escapeHtml(args.studentName);
  return {
    subject: `Please confirm ${args.studentName}'s Aimers account`,
    text: `Dear ${args.guardianName},\n\n${args.studentName} has registered on Aimers and gave your email as their parent or guardian. Because they are under 18, we need your consent before they can buy a course.\n\nOpen this link to review and confirm: ${args.link}\n\nThe link is valid for 7 days.`,
    html: layout(`<p>Dear ${g},</p>
<p>${s} has registered on Aimers and gave your email as their parent or guardian. Because they are under 18, we need your consent before they can buy a course.</p>
<p><a href="${escapeHtml(args.link)}" style="display:inline-block;background:#c9a227;color:#071428;padding:12px 20px;border-radius:8px;font-weight:bold;text-decoration:none">Review and confirm</a></p>
<p>The link is valid for 7 days.</p>`),
  };
}
```

`app/api/dev/outbox/route.ts`
```ts
import { NextResponse, type NextRequest } from "next/server";
import { connectDB } from "@/lib/db/connect";
import { DevEmail } from "@/lib/db/models";
import { emailMode } from "@/lib/email/send";

/** Development/test only: the latest email sent to ?to=. Returns 404 whenever real SMTP is in use or in production. */
export async function GET(request: NextRequest) {
  let mode: "smtp" | "outbox";
  try {
    mode = emailMode();
  } catch {
    mode = "smtp";
  }
  if (mode !== "outbox") return NextResponse.json({ error: { code: "not_found", message: "Not found" } }, { status: 404 });
  const to = request.nextUrl.searchParams.get("to")?.trim().toLowerCase();
  if (!to) return NextResponse.json({ error: { code: "bad_request", message: "to is required" } }, { status: 422 });
  await connectDB();
  const email = await DevEmail.findOne({ to }).sort({ createdAt: -1 }).lean();
  if (!email) return NextResponse.json({ error: { code: "not_found", message: "No email" } }, { status: 404 });
  return NextResponse.json({ subject: email.subject, text: email.text, sentAt: email.createdAt });
}
```

Append to `.env.example`:
```
# Gmail SMTP (App Password). Leave empty locally: emails then go to the dev outbox and the server log.
SMTP_USER=
SMTP_PASS=
EMAIL_FROM="Aimers <your-gmail@gmail.com>"
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run tests/unit/email-templates.test.ts tests/integration/email.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/email lib/db/models app/api/dev .env.example tests/unit/email-templates.test.ts tests/integration/email.test.ts package.json package-lock.json
git commit -m "feat(email): Gmail SMTP sender with dev outbox and templates"
```

---

### Task 2: Role and age helpers (pure functions)

**Files:**
- Create: `lib/auth/roles.ts`, `lib/auth/age.ts`
- Test: `tests/unit/auth-helpers.test.ts`

**Interfaces:**
- Produces:
  - `ROLES = ["student","teacher","admin"] as const`, `type Role`, `isRole(v: unknown): v is Role`, `dashboardPathFor(role: Role): "/student" | "/teacher" | "/admin"`, `safeNextPath(next: string | null | undefined): string | null`.
  - `todayInIndia(now?: Date): string` (YYYY-MM-DD), `ageOn(dob: string, today: string): number`, `isMinor(dob: string | null | undefined, today: string): boolean`, `needsGuardianConsent(user: { role: string; dateOfBirth?: string | null; guardianConsentAt?: Date | string | null }, today: string): boolean`.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from "vitest";
import { dashboardPathFor, isRole, safeNextPath } from "@/lib/auth/roles";
import { ageOn, isMinor, needsGuardianConsent, todayInIndia } from "@/lib/auth/age";

describe("roles", () => {
  it("maps roles to dashboards", () => {
    expect(dashboardPathFor("student")).toBe("/student");
    expect(dashboardPathFor("teacher")).toBe("/teacher");
    expect(dashboardPathFor("admin")).toBe("/admin");
  });
  it("recognises roles", () => {
    expect(isRole("admin")).toBe(true);
    expect(isRole("root")).toBe(false);
  });
  it("only allows same-site relative next paths", () => {
    expect(safeNextPath("/courses/x?a=1")).toBe("/courses/x?a=1");
    expect(safeNextPath("//evil.com")).toBeNull();
    expect(safeNextPath("https://evil.com")).toBeNull();
    expect(safeNextPath("/\\evil.com")).toBeNull();
    expect(safeNextPath("")).toBeNull();
    expect(safeNextPath(null)).toBeNull();
  });
});

describe("age", () => {
  it("uses the Indian calendar date", () => {
    // 2026-12-16 20:00 UTC is already 17 Dec in India (UTC+5:30)
    expect(todayInIndia(new Date("2026-12-16T20:00:00Z"))).toBe("2026-12-17");
  });
  it("counts birthdays exactly", () => {
    expect(ageOn("2008-12-17", "2026-12-16")).toBe(17);
    expect(ageOn("2008-12-16", "2026-12-16")).toBe(18);
  });
  it("decides minors and guardian consent", () => {
    expect(isMinor("2010-01-01", "2026-12-16")).toBe(true);
    expect(isMinor("2000-01-01", "2026-12-16")).toBe(false);
    expect(isMinor(null, "2026-12-16")).toBe(false);
    const minor = { role: "student", dateOfBirth: "2010-01-01", guardianConsentAt: null };
    expect(needsGuardianConsent(minor, "2026-12-16")).toBe(true);
    expect(needsGuardianConsent({ ...minor, guardianConsentAt: new Date() }, "2026-12-16")).toBe(false);
    expect(needsGuardianConsent({ ...minor, role: "teacher" }, "2026-12-16")).toBe(false);
  });
});
```
Save as `tests/unit/auth-helpers.test.ts`.

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run tests/unit/auth-helpers.test.ts`
Expected: FAIL, because the modules cannot be resolved.

- [ ] **Step 3: Implement**

`lib/auth/roles.ts`
```ts
export const ROLES = ["student", "teacher", "admin"] as const;
export type Role = (typeof ROLES)[number];

export function isRole(v: unknown): v is Role {
  return typeof v === "string" && (ROLES as readonly string[]).includes(v);
}

const DASHBOARDS = { student: "/student", teacher: "/teacher", admin: "/admin" } as const satisfies Record<Role, string>;

export function dashboardPathFor(role: Role): (typeof DASHBOARDS)[Role] {
  return DASHBOARDS[role];
}

/** Accepts only same-site absolute paths ("/x"), so a ?next= value can never redirect off-site. */
export function safeNextPath(next: string | null | undefined): string | null {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return null;
  return next;
}
```

`lib/auth/age.ts`
```ts
/** Today's date in India as YYYY-MM-DD. Ages are decided on the Indian calendar date. */
export function todayInIndia(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** Whole years between a YYYY-MM-DD birth date and a YYYY-MM-DD "today". */
export function ageOn(dob: string, today: string): number {
  const [by, bm, bd] = dob.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  let age = ty - by;
  if (tm < bm || (tm === bm && td < bd)) age -= 1;
  return age;
}

export function isMinor(dob: string | null | undefined, today: string): boolean {
  return !!dob && ageOn(dob, today) < 18;
}

export function needsGuardianConsent(
  user: { role: string; dateOfBirth?: string | null; guardianConsentAt?: Date | string | null },
  today: string,
): boolean {
  return user.role === "student" && isMinor(user.dateOfBirth, today) && !user.guardianConsentAt;
}
```

- [ ] **Step 4: Run it to verify it passes**

Run: `npx vitest run tests/unit/auth-helpers.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/auth/roles.ts lib/auth/age.ts tests/unit/auth-helpers.test.ts
git commit -m "feat(auth): role, safe-redirect and age helpers"
```

---

### Task 3: OTP send throttle

**Files:**
- Create: `lib/db/models/otp-throttle.ts`, `lib/auth/otp-throttle.ts`
- Modify: `lib/db/models/index.ts`, `.env.example`
- Test: `tests/integration/otp-throttle.test.ts`

**Interfaces:**
- Consumes: `checkRateLimit(key, limit, windowSec): Promise<boolean>` from `lib/rate-limit.ts`.
- Produces: `checkOtpSendAllowed(email: string, ip: string, now?: Date): Promise<{ ok: true } | { ok: false; reason: "too_soon" | "hourly_limit" | "ip_limit"; retryAfterSec: number }>`, plus the constants `OTP_RESEND_GAP_SEC = 60` and `OTP_MAX_PER_HOUR = 10`.

- [ ] **Step 1: Write the failing test**

```ts
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { checkOtpSendAllowed } from "@/lib/auth/otp-throttle";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const t0 = new Date("2026-12-16T10:00:00Z");
const at = (sec: number) => new Date(t0.getTime() + sec * 1000);

describe("checkOtpSendAllowed", () => {
  it("enforces 60 seconds between sends to the same email", async () => {
    expect(await checkOtpSendAllowed("a@x.com", "1.1.1.1", at(0))).toEqual({ ok: true });
    expect(await checkOtpSendAllowed("A@x.com", "1.1.1.1", at(59))).toEqual({ ok: false, reason: "too_soon", retryAfterSec: 1 });
    expect(await checkOtpSendAllowed("a@x.com", "1.1.1.1", at(60))).toEqual({ ok: true });
  });

  it("allows at most 10 sends per email per hour", async () => {
    for (let i = 0; i < 10; i++) expect((await checkOtpSendAllowed("b@x.com", "2.2.2.2", at(i * 61))).ok).toBe(true);
    const blocked = await checkOtpSendAllowed("b@x.com", "2.2.2.2", at(10 * 61));
    expect(blocked).toMatchObject({ ok: false, reason: "hourly_limit" });
    expect((await checkOtpSendAllowed("b@x.com", "2.2.2.2", at(3600 + 61))).ok).toBe(true);
  });

  it("limits sends per IP across different emails", async () => {
    process.env.OTP_IP_HOURLY_LIMIT = "3";
    for (let i = 0; i < 3; i++) expect((await checkOtpSendAllowed(`u${i}@x.com`, "9.9.9.9", at(i))).ok).toBe(true);
    expect(await checkOtpSendAllowed("u9@x.com", "9.9.9.9", at(5))).toMatchObject({ ok: false, reason: "ip_limit" });
    delete process.env.OTP_IP_HOURLY_LIMIT;
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run tests/integration/otp-throttle.test.ts`
Expected: FAIL, because the module cannot be resolved.

- [ ] **Step 3: Implement**

`lib/db/models/otp-throttle.ts`
```ts
import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const schema = new Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  sends: { type: [Date], default: [] },
  expiresAt: { type: Date, required: true },
});
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type OtpThrottleDoc = InferSchemaType<typeof schema>;
export const OtpThrottle: Model<OtpThrottleDoc> =
  (models.OtpThrottle as Model<OtpThrottleDoc>) ?? model<OtpThrottleDoc>("OtpThrottle", schema);
```
Append `export * from "./otp-throttle";` to `lib/db/models/index.ts`.

`lib/auth/otp-throttle.ts`
```ts
import { connectDB } from "@/lib/db/connect";
import { OtpThrottle } from "@/lib/db/models";
import { checkRateLimit } from "@/lib/rate-limit";

export const OTP_RESEND_GAP_SEC = 60;
export const OTP_MAX_PER_HOUR = 10;
const HOUR_MS = 3_600_000;

function ipHourlyLimit(): number {
  return Number(process.env.OTP_IP_HOURLY_LIMIT) || 30;
}

export type OtpSendCheck = { ok: true } | { ok: false; reason: "too_soon" | "hourly_limit" | "ip_limit"; retryAfterSec: number };

/** Records the send when allowed. Spec §6.2: 60 s between resends, 10 per address per hour, plus a per-IP cap. */
export async function checkOtpSendAllowed(email: string, ip: string, now: Date = new Date()): Promise<OtpSendCheck> {
  await connectDB();
  const key = email.trim().toLowerCase();
  const doc = await OtpThrottle.findOne({ email: key }).lean();
  const sends = (doc?.sends ?? []) as unknown as Date[];
  const recent = sends.filter((d) => now.getTime() - d.getTime() < HOUR_MS);
  const last = recent.at(-1);

  if (last) {
    const sinceMs = now.getTime() - last.getTime();
    if (sinceMs < OTP_RESEND_GAP_SEC * 1000) {
      return { ok: false, reason: "too_soon", retryAfterSec: Math.ceil((OTP_RESEND_GAP_SEC * 1000 - sinceMs) / 1000) };
    }
  }
  if (recent.length >= OTP_MAX_PER_HOUR) {
    return { ok: false, reason: "hourly_limit", retryAfterSec: Math.ceil((recent[0].getTime() + HOUR_MS - now.getTime()) / 1000) };
  }
  if (!(await checkRateLimit(`otp-ip:${ip}`, ipHourlyLimit(), 3600))) {
    return { ok: false, reason: "ip_limit", retryAfterSec: 3600 };
  }

  await OtpThrottle.updateOne(
    { email: key },
    { $set: { sends: [...recent, now], expiresAt: new Date(now.getTime() + HOUR_MS) } },
    { upsert: true },
  );
  return { ok: true };
}
```

Note: `checkRateLimit` buckets by real time, not by `now`. The IP test still passes because all its sends land in the same real hour.

Append to `.env.example`:
```
# Optional: OTP emails allowed per IP address per hour (default 30)
OTP_IP_HOURLY_LIMIT=
```

- [ ] **Step 4: Run it to verify it passes**

Run: `npx vitest run tests/integration/otp-throttle.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/db/models lib/auth/otp-throttle.ts tests/integration/otp-throttle.test.ts .env.example
git commit -m "feat(auth): exact per-email OTP resend throttle and per-IP cap"
```

---

### Task 4: Better Auth configuration and HTTP handler

**Files:**
- Create: `lib/auth/auth.ts`, `app/api/auth/[...all]/route.ts`
- Modify: `.env.example`
- Test: `tests/helpers/auth.ts`, `tests/integration/auth-config.test.ts`

**Interfaces:**
- Consumes: `checkOtpSendAllowed` (Task 3), `sendEmail`/`otpEmail` (Task 1), `connectDB`.
- Produces:
  - `createAuth(opts: { db: Db; sendOtp: (args: { email: string; otp: string }) => Promise<void>; nextjs?: boolean; baseURL?: string; secret?: string }): Auth`
  - `type Auth`
  - `getAuth(): Promise<Auth>` (an app singleton on the Mongoose connection)
  - `type AuthUser` (Better Auth's user plus our fields).
  - User fields: `role`, `status`, `mobile`, `city`, `state`, `qualification`, `targetExam`, `targetYear`, `coursePreference`, `dateOfBirth`, `guardianName`, `guardianEmail`, `guardianConsentAt`, `termsAcceptedAt`.
- Test helper: `makeTestAuth(): { auth: Auth; sent: { email: string; otp: string }[] }` and `cookieFrom(headers: Headers): Headers`.

- [ ] **Step 1: Write the test helper and the failing test**

`tests/helpers/auth.ts`
```ts
import mongoose from "mongoose";
import { createAuth, type Auth } from "@/lib/auth/auth";

export function makeTestAuth(): { auth: Auth; sent: { email: string; otp: string }[] } {
  const sent: { email: string; otp: string }[] = [];
  const auth = createAuth({
    db: mongoose.connection.db!,
    sendOtp: async (m) => void sent.push(m),
    nextjs: false,
    baseURL: "http://localhost:3000",
    secret: "test-secret-test-secret-test-secret-123",
  });
  return { auth, sent };
}

/** Turns a Set-Cookie response header into a Cookie request header. */
export function cookieFrom(res: Headers): Headers {
  const cookies = res.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  return new Headers({ cookie: cookies });
}
```

`tests/integration/auth-config.test.ts`
```ts
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { cookieFrom, makeTestAuth } from "../helpers/auth";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const h = () => new Headers({ "x-forwarded-for": "10.0.0.1" });

describe("better auth config", () => {
  it("does not create accounts for unknown emails (sign-up disabled)", async () => {
    const { auth, sent } = makeTestAuth();
    await auth.api.sendVerificationOTP({ body: { email: "nobody@x.com", type: "sign-in" }, headers: h() });
    expect(sent).toHaveLength(0);
  });

  it("verifies an existing unverified user and returns a session with role", async () => {
    const { auth, sent } = makeTestAuth();
    const ctx = await auth.$context;
    await ctx.internalAdapter.createUser({ email: "s@x.com", name: "S", emailVerified: false, role: "student", status: "active" }, { method: "email-otp" });
    await auth.api.sendVerificationOTP({ body: { email: "s@x.com", type: "sign-in" }, headers: h() });
    expect(sent[0].otp).toMatch(/^\d{6}$/);
    const res = await auth.api.signInEmailOTP({ body: { email: "s@x.com", otp: sent[0].otp }, headers: h(), returnHeaders: true });
    const session = await auth.api.getSession({ headers: cookieFrom(res.headers) });
    expect(session?.user.emailVerified).toBe(true);
    expect(session?.user.role).toBe("student");
  });

  it("stores OTPs hashed", async () => {
    const { auth, sent } = makeTestAuth();
    const ctx = await auth.$context;
    await ctx.internalAdapter.createUser({ email: "h@x.com", name: "H", emailVerified: true }, { method: "email-otp" });
    await auth.api.sendVerificationOTP({ body: { email: "h@x.com", type: "sign-in" }, headers: h() });
    const raw = await (await import("mongoose")).default.connection.db!.collection("verifications").findOne({});
    expect(JSON.stringify(raw)).not.toContain(sent[0].otp);
  });

  it("throttles a second send within 60 seconds", async () => {
    const { auth } = makeTestAuth();
    const ctx = await auth.$context;
    await ctx.internalAdapter.createUser({ email: "t@x.com", name: "T", emailVerified: true }, { method: "email-otp" });
    await auth.api.sendVerificationOTP({ body: { email: "t@x.com", type: "sign-in" }, headers: h() });
    await expect(auth.api.sendVerificationOTP({ body: { email: "t@x.com", type: "sign-in" }, headers: h() })).rejects.toMatchObject({
      status: "TOO_MANY_REQUESTS",
    });
  });

  it("blocks sessions for suspended users", async () => {
    const { auth, sent } = makeTestAuth();
    const ctx = await auth.$context;
    await ctx.internalAdapter.createUser({ email: "x@x.com", name: "X", emailVerified: true, status: "suspended" }, { method: "email-otp" });
    await auth.api.sendVerificationOTP({ body: { email: "x@x.com", type: "sign-in" }, headers: h() });
    await expect(auth.api.signInEmailOTP({ body: { email: "x@x.com", otp: sent[0].otp }, headers: h() })).rejects.toBeTruthy();
  });

  it("locks the code after 5 wrong attempts", async () => {
    const { auth, sent } = makeTestAuth();
    const ctx = await auth.$context;
    await ctx.internalAdapter.createUser({ email: "w@x.com", name: "W", emailVerified: true }, { method: "email-otp" });
    await auth.api.sendVerificationOTP({ body: { email: "w@x.com", type: "sign-in" }, headers: h() });
    for (let i = 0; i < 5; i++) {
      await expect(auth.api.signInEmailOTP({ body: { email: "w@x.com", otp: "000000" }, headers: h() })).rejects.toBeTruthy();
    }
    await expect(auth.api.signInEmailOTP({ body: { email: "w@x.com", otp: sent[0].otp }, headers: h() })).rejects.toMatchObject({
      body: { code: "TOO_MANY_ATTEMPTS" },
    });
  });
});
```

If `"000000"` happens to be the real code (a 1-in-a-million chance), the lock test is flaky. Accept that risk, or pick a wrong code that differs from `sent[0].otp`.

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run tests/integration/auth-config.test.ts`
Expected: FAIL, because `@/lib/auth/auth` cannot be resolved.

- [ ] **Step 3: Implement**

`lib/auth/auth.ts`
```ts
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { nextCookies } from "better-auth/next-js";
import { emailOTP } from "better-auth/plugins/email-otp";
import type { Db } from "mongodb";
import { connectDB } from "@/lib/db/connect";
import { otpEmail } from "@/lib/email/templates";
import { sendEmail } from "@/lib/email/send";
import { checkOtpSendAllowed } from "./otp-throttle";

const THROTTLE_MESSAGES = {
  too_soon: "Please wait a minute before asking for another code.",
  hourly_limit: "Too many codes requested for this email. Please try again in an hour.",
  ip_limit: "Too many requests from your network. Please try again later.",
} as const;

export function clientIp(headers: Headers | undefined): string {
  return headers?.get("x-nf-client-connection-ip") ?? headers?.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}

type CreateAuthOptions = {
  db: Db;
  sendOtp: (args: { email: string; otp: string }) => Promise<void>;
  /** Adds the nextCookies plugin so Server Actions can set the session cookie. Off in unit tests. */
  nextjs?: boolean;
  baseURL?: string;
  secret?: string;
};

export function createAuth(opts: CreateAuthOptions) {
  return betterAuth({
    baseURL: opts.baseURL ?? process.env.BETTER_AUTH_URL ?? process.env.NEXT_PUBLIC_SITE_URL,
    secret: opts.secret ?? process.env.BETTER_AUTH_SECRET,
    database: mongodbAdapter(opts.db, { transaction: false }),
    user: {
      modelName: "users",
      additionalFields: {
        role: { type: "string", required: false, defaultValue: "student", input: false },
        status: { type: "string", required: false, defaultValue: "active", input: false },
        mobile: { type: "string", required: false, input: false },
        city: { type: "string", required: false, input: false },
        state: { type: "string", required: false, input: false },
        qualification: { type: "string", required: false, input: false },
        targetExam: { type: "string", required: false, input: false },
        targetYear: { type: "number", required: false, input: false },
        coursePreference: { type: "string", required: false, input: false },
        dateOfBirth: { type: "string", required: false, input: false },
        guardianName: { type: "string", required: false, input: false },
        guardianEmail: { type: "string", required: false, input: false },
        guardianConsentAt: { type: "date", required: false, input: false },
        termsAcceptedAt: { type: "date", required: false, input: false },
      },
    },
    session: { modelName: "sessions", expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24 },
    verification: { modelName: "verifications" },
    account: { modelName: "accounts" },
    rateLimit: { storage: "database", modelName: "authRateLimits", customRules: { "/sign-in/email-otp": { window: 60, max: 10 } } },
    advanced: { cookiePrefix: "aimers", ipAddress: { ipAddressHeaders: ["x-nf-client-connection-ip", "x-forwarded-for"] } },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/email-otp/send-verification-otp") return;
        const email = String((ctx.body as { email?: unknown } | undefined)?.email ?? "").toLowerCase();
        const check = await checkOtpSendAllowed(email, clientIp(ctx.headers));
        if (!check.ok) {
          throw new APIError("TOO_MANY_REQUESTS", { code: `OTP_${check.reason.toUpperCase()}`, message: THROTTLE_MESSAGES[check.reason] });
        }
      }),
    },
    databaseHooks: {
      session: {
        create: {
          before: async (session, ctx) => {
            const user = await ctx?.context.internalAdapter.findUserById(session.userId);
            if ((user as { status?: string } | null)?.status === "suspended") return false;
          },
        },
      },
    },
    plugins: [
      emailOTP({
        otpLength: 6,
        expiresIn: 600,
        allowedAttempts: 5,
        storeOTP: "hashed",
        disableSignUp: true,
        sendVerificationOTP: async ({ email, otp }) => opts.sendOtp({ email, otp }),
      }),
      ...(opts.nextjs === false ? [] : [nextCookies()]),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
export type AuthUser = Auth["$Infer"]["Session"]["user"];

const g = globalThis as unknown as { _aimersAuth?: Promise<Auth> };

/** App singleton. Shares the Mongoose connection's database so there is only one connection pool. */
export function getAuth(): Promise<Auth> {
  g._aimersAuth ??= connectDB()
    .then((m) =>
      createAuth({
        db: m.connection.db!,
        sendOtp: ({ email, otp }) => sendEmail({ to: email, ...otpEmail(otp) }),
      }),
    )
    .catch((err) => {
      g._aimersAuth = undefined;
      throw err;
    });
  return g._aimersAuth;
}
```

`app/api/auth/[...all]/route.ts`
```ts
import { getAuth } from "@/lib/auth/auth";

async function handle(request: Request) {
  const auth = await getAuth();
  return auth.handler(request);
}

export { handle as GET, handle as POST };
```

Append to `.env.example`:
```
# Better Auth: a random 32+ character secret (generate with: openssl rand -base64 32) and the site URL
BETTER_AUTH_SECRET=
BETTER_AUTH_URL=http://localhost:3000
```

- [ ] **Step 4: Run it to verify it passes**

Run: `npx vitest run tests/integration/auth-config.test.ts`
Expected: PASS. If an import path differs in Better Auth 1.7, fix it by checking `node_modules/better-auth/package.json` `exports`. The names used above were checked on 2026-12-16: `better-auth/api`, `better-auth/adapters/mongodb`, `better-auth/next-js` and `better-auth/plugins/email-otp`.

- [ ] **Step 5: Run lint and typecheck**

Run: `npm run lint && npm run typecheck`
Expected: clean.

- [ ] **Step 6: Commit**

```bash
git add lib/auth/auth.ts app/api/auth tests/helpers/auth.ts tests/integration/auth-config.test.ts .env.example
git commit -m "feat(auth): Better Auth with email OTP, Mongo adapter, throttle and suspension hooks"
```

---

### Task 5: Audit log and guardian consent

**Files:**
- Create: `lib/db/models/audit-log.ts`, `lib/db/models/guardian-consent.ts`, `lib/audit/write-audit.ts`, `lib/auth/guardian-consent.ts`
- Modify: `lib/db/models/index.ts`
- Test: `tests/integration/guardian-consent.test.ts`

**Interfaces:**
- Consumes: `sendEmail`, `guardianConsentEmail` (Task 1), `getSiteUrl()` from `lib/seo.ts`.
- Produces:
  - `writeAudit(e: { actorId: string | null; actorRole: string; action: string; targetType: string; targetId: string; meta?: Record<string, unknown> }): Promise<void>`
  - `requestGuardianConsent(user: { id: string; name: string; guardianName?: string | null; guardianEmail?: string | null }): Promise<"sent" | "already_pending" | "no_guardian">`
  - `getConsentRequest(token: string): Promise<{ studentName: string; guardianName: string } | null>`
  - `confirmGuardianConsent(token: string, meta: { ip: string }): Promise<boolean>`
  - `recordGuardianConsentByAdmin(userId: string, adminId: string): Promise<void>`

- [ ] **Step 1: Write the failing test**

```ts
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { AuditLog, DevEmail } from "@/lib/db/models";
import { confirmGuardianConsent, getConsentRequest, recordGuardianConsentByAdmin, requestGuardianConsent } from "@/lib/auth/guardian-consent";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

async function makeMinor() {
  const users = mongoose.connection.db!.collection("users");
  const { insertedId } = await users.insertOne({ name: "Ravi", email: "ravi@x.com", role: "student", guardianName: "Sunita", guardianEmail: "mum@x.com" });
  return { id: insertedId.toString(), name: "Ravi", guardianName: "Sunita", guardianEmail: "mum@x.com" };
}
const tokenFrom = (text: string) => text.match(/guardian-consent\/([A-Za-z0-9_-]+)/)![1];

describe("guardian consent", () => {
  it("emails the guardian once, then confirms with the link token", async () => {
    const user = await makeMinor();
    expect(await requestGuardianConsent(user)).toBe("sent");
    expect(await requestGuardianConsent(user)).toBe("already_pending");
    const email = await DevEmail.findOne({ to: "mum@x.com" }).lean();
    const token = tokenFrom(email!.text);

    expect(await getConsentRequest(token)).toEqual({ studentName: "Ravi", guardianName: "Sunita" });
    expect(await confirmGuardianConsent(token, { ip: "1.2.3.4" })).toBe(true);
    expect(await confirmGuardianConsent(token, { ip: "1.2.3.4" })).toBe(false);
    expect(await getConsentRequest(token)).toBeNull();

    const saved = await mongoose.connection.db!.collection("users").findOne({ email: "ravi@x.com" });
    expect(saved?.guardianConsentAt).toBeInstanceOf(Date);
    expect(await AuditLog.countDocuments({ action: "guardian.consent.confirmed" })).toBe(1);
  });

  it("rejects unknown tokens and skips users without a guardian", async () => {
    expect(await getConsentRequest("nope")).toBeNull();
    expect(await requestGuardianConsent({ id: new mongoose.Types.ObjectId().toString(), name: "A" })).toBe("no_guardian");
  });

  it("lets an admin record consent manually, with an audit entry", async () => {
    const user = await makeMinor();
    const adminId = new mongoose.Types.ObjectId().toString();
    await recordGuardianConsentByAdmin(user.id, adminId);
    const saved = await mongoose.connection.db!.collection("users").findOne({ email: "ravi@x.com" });
    expect(saved?.guardianConsentAt).toBeInstanceOf(Date);
    expect(await AuditLog.findOne({ action: "guardian.consent.recorded_by_admin" }).lean()).toMatchObject({ actorRole: "admin" });
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npx vitest run tests/integration/guardian-consent.test.ts`
Expected: FAIL, because the modules cannot be resolved.

- [ ] **Step 3: Implement**

`lib/db/models/audit-log.ts`
```ts
import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const schema = new Schema(
  {
    actor: { type: Schema.Types.ObjectId, default: null },
    actorRole: { type: String, required: true },
    action: { type: String, required: true, index: true },
    targetType: { type: String, required: true },
    targetId: { type: String, required: true, index: true },
    meta: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

export type AuditLogDoc = InferSchemaType<typeof schema>;
export const AuditLog: Model<AuditLogDoc> = (models.AuditLog as Model<AuditLogDoc>) ?? model<AuditLogDoc>("AuditLog", schema);
```

`lib/db/models/guardian-consent.ts`
```ts
import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const schema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    guardianEmail: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

export type GuardianConsentDoc = InferSchemaType<typeof schema>;
export const GuardianConsent: Model<GuardianConsentDoc> =
  (models.GuardianConsent as Model<GuardianConsentDoc>) ?? model<GuardianConsentDoc>("GuardianConsent", schema);
```
Append `export * from "./audit-log";` and `export * from "./guardian-consent";` to `lib/db/models/index.ts`.

`lib/audit/write-audit.ts`
```ts
import mongoose from "mongoose";
import { connectDB } from "@/lib/db/connect";
import { AuditLog } from "@/lib/db/models";

export type AuditEntry = {
  actorId: string | null;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  meta?: Record<string, unknown>;
};

export async function writeAudit(e: AuditEntry): Promise<void> {
  await connectDB();
  await AuditLog.create({
    actor: e.actorId ? new mongoose.Types.ObjectId(e.actorId) : null,
    actorRole: e.actorRole,
    action: e.action,
    targetType: e.targetType,
    targetId: e.targetId,
    meta: e.meta ?? {},
  });
}
```

`lib/auth/guardian-consent.ts`
```ts
import { createHash, randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { writeAudit } from "@/lib/audit/write-audit";
import { connectDB } from "@/lib/db/connect";
import { GuardianConsent } from "@/lib/db/models";
import { guardianConsentEmail } from "@/lib/email/templates";
import { sendEmail } from "@/lib/email/send";
import { absoluteUrl } from "@/lib/seo";

const TTL_MS = 7 * 24 * 3_600_000;
const hash = (token: string) => createHash("sha256").update(token).digest("hex");
const users = () => mongoose.connection.db!.collection("users");

export async function requestGuardianConsent(user: {
  id: string;
  name: string;
  guardianName?: string | null;
  guardianEmail?: string | null;
}): Promise<"sent" | "already_pending" | "no_guardian"> {
  if (!user.guardianEmail || !user.guardianName) return "no_guardian";
  await connectDB();
  const userId = new mongoose.Types.ObjectId(user.id);
  const pending = await GuardianConsent.exists({ user: userId, usedAt: null, expiresAt: { $gt: new Date() } });
  if (pending) return "already_pending";

  const token = randomBytes(32).toString("base64url");
  await GuardianConsent.create({ user: userId, tokenHash: hash(token), guardianEmail: user.guardianEmail, expiresAt: new Date(Date.now() + TTL_MS) });
  const link = absoluteUrl(`/guardian-consent/${token}`);
  await sendEmail({ to: user.guardianEmail, ...guardianConsentEmail({ guardianName: user.guardianName, studentName: user.name, link }) });
  return "sent";
}

async function findValid(token: string) {
  await connectDB();
  return GuardianConsent.findOne({ tokenHash: hash(token), usedAt: null, expiresAt: { $gt: new Date() } }).lean();
}

export async function getConsentRequest(token: string): Promise<{ studentName: string; guardianName: string } | null> {
  const req = await findValid(token);
  if (!req) return null;
  const user = await users().findOne({ _id: req.user });
  if (!user) return null;
  return { studentName: String(user.name), guardianName: String(user.guardianName ?? "") };
}

export async function confirmGuardianConsent(token: string, meta: { ip: string }): Promise<boolean> {
  await connectDB();
  const now = new Date();
  const req = await GuardianConsent.findOneAndUpdate(
    { tokenHash: hash(token), usedAt: null, expiresAt: { $gt: now } },
    { $set: { usedAt: now } },
    { returnDocument: "after" },
  ).lean();
  if (!req) return false;
  await users().updateOne({ _id: req.user }, { $set: { guardianConsentAt: now, updatedAt: now } });
  await writeAudit({
    actorId: null,
    actorRole: "guardian",
    action: "guardian.consent.confirmed",
    targetType: "user",
    targetId: req.user.toString(),
    meta: { ip: meta.ip, guardianEmail: req.guardianEmail },
  });
  return true;
}

export async function recordGuardianConsentByAdmin(userId: string, adminId: string): Promise<void> {
  await connectDB();
  const now = new Date();
  await users().updateOne({ _id: new mongoose.Types.ObjectId(userId) }, { $set: { guardianConsentAt: now, updatedAt: now } });
  await writeAudit({ actorId: adminId, actorRole: "admin", action: "guardian.consent.recorded_by_admin", targetType: "user", targetId: userId });
}
```

Check that `absoluteUrl` exists in `lib/seo.ts`. If it doesn't, use `` `${getSiteUrl()}/guardian-consent/${token}` ``.

- [ ] **Step 4: Run it to verify it passes**

Run: `npx vitest run tests/integration/guardian-consent.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/db/models lib/audit lib/auth/guardian-consent.ts tests/integration/guardian-consent.test.ts
git commit -m "feat(auth): guardian consent tokens and audit log"
```

---

### Task 6: Registration schema and auth flows

**Files:**
- Create: `lib/auth/registration-schema.ts`, `lib/auth/flows.ts`
- Test: `tests/unit/registration-schema.test.ts`, `tests/integration/auth-flows.test.ts`

**Interfaces:**
- Consumes: `Auth`, `clientIp` (Task 4), `isMinor`, `todayInIndia` (Task 2), `requestGuardianConsent` (Task 5).
- Produces:
  - `registrationSchema(opts: { examSlugs: string[]; today: string })`, which returns a Zod schema; `type RegistrationInput`.
  - `registerStudent(auth: Auth, input: RegistrationInput, now?: Date): Promise<{ ok: true } | { ok: false; reason: "already_registered" }>`
  - `requestOtp(auth: Auth, email: string, headers: Headers): Promise<{ ok: true } | { ok: false; message: string }>`
  - `verifyOtp(auth: Auth, input: { email: string; otp: string }, headers: Headers): Promise<{ ok: true; role: Role; headers: Headers } | { ok: false; message: string }>`

- [ ] **Step 1: Write the failing tests**

`tests/unit/registration-schema.test.ts`
```ts
import { describe, expect, it } from "vitest";
import { registrationSchema } from "@/lib/auth/registration-schema";

const schema = registrationSchema({ examSlugs: ["pau-cet", "ppmet"], today: "2026-12-16" });
const adult = {
  name: "Asha Rani", email: "Asha@Example.com", mobile: "98765 43210", city: "Ludhiana", state: "Punjab",
  qualification: "12th pass", targetExam: "pau-cet", targetYear: "2027", coursePreference: "",
  dateOfBirth: "2005-05-05", acceptTerms: "on",
};

describe("registrationSchema", () => {
  it("accepts and normalises an adult", () => {
    const r = schema.parse(adult);
    expect(r.email).toBe("asha@example.com");
    expect(r.mobile).toBe("9876543210");
    expect(r.targetYear).toBe(2027);
    expect(r.guardianName).toBeUndefined();
  });

  it("requires terms, a known exam and a valid Indian mobile", () => {
    const res = schema.safeParse({ ...adult, acceptTerms: undefined, targetExam: "nope", mobile: "12345" });
    expect(res.success).toBe(false);
    const fields = Object.keys(res.error!.flatten().fieldErrors);
    expect(fields).toEqual(expect.arrayContaining(["acceptTerms", "targetExam", "mobile"]));
  });

  it("requires guardian details for under-18s, different from the student's email", () => {
    const minor = { ...adult, dateOfBirth: "2010-01-01" };
    const missing = schema.safeParse(minor);
    expect(Object.keys(missing.error!.flatten().fieldErrors)).toEqual(expect.arrayContaining(["guardianName", "guardianEmail"]));
    const same = schema.safeParse({ ...minor, guardianName: "Mum", guardianEmail: "asha@example.com" });
    expect(same.error!.flatten().fieldErrors.guardianEmail).toBeTruthy();
    expect(schema.parse({ ...minor, guardianName: "Mum", guardianEmail: "mum@example.com" }).guardianEmail).toBe("mum@example.com");
  });

  it("rejects impossible birth dates and past target years", () => {
    expect(schema.safeParse({ ...adult, dateOfBirth: "2025-01-01" }).success).toBe(false);
    expect(schema.safeParse({ ...adult, targetYear: "2020" }).success).toBe(false);
  });
});
```

`tests/integration/auth-flows.test.ts`
```ts
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { cookieFrom, makeTestAuth } from "../helpers/auth";
import { DevEmail } from "@/lib/db/models";
import { registerStudent, requestOtp, verifyOtp } from "@/lib/auth/flows";
import type { RegistrationInput } from "@/lib/auth/registration-schema";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const h = () => new Headers({ "x-forwarded-for": "10.0.0.2" });
const input: RegistrationInput = {
  name: "Asha", email: "asha@x.com", mobile: "9876543210", city: "Ludhiana", state: "Punjab", qualification: "12th pass",
  targetExam: "pau-cet", targetYear: 2027, coursePreference: undefined, dateOfBirth: "2005-05-05", acceptTerms: true,
};

describe("auth flows", () => {
  it("registers, sends a code, verifies and signs in as a student", async () => {
    const { auth, sent } = makeTestAuth();
    expect(await registerStudent(auth, input)).toEqual({ ok: true });
    expect(await requestOtp(auth, "asha@x.com", h())).toEqual({ ok: true });
    const res = await verifyOtp(auth, { email: "asha@x.com", otp: sent[0].otp }, h());
    expect(res).toMatchObject({ ok: true, role: "student" });
    const session = await auth.api.getSession({ headers: cookieFrom((res as { headers: Headers }).headers) });
    expect(session?.user).toMatchObject({ email: "asha@x.com", mobile: "9876543210", targetExam: "pau-cet", emailVerified: true });
    expect(session?.user.termsAcceptedAt).toBeTruthy();
  });

  it("refuses to register an already verified email, but lets an unverified one re-register", async () => {
    const { auth, sent } = makeTestAuth();
    await registerStudent(auth, input);
    expect(await registerStudent(auth, { ...input, name: "Asha R" })).toEqual({ ok: true });
    await requestOtp(auth, input.email, h());
    await verifyOtp(auth, { email: input.email, otp: sent[0].otp }, h());
    expect(await registerStudent(auth, input)).toEqual({ ok: false, reason: "already_registered" });
  });

  it("gives friendly messages for wrong codes", async () => {
    const { auth, sent } = makeTestAuth();
    await registerStudent(auth, input);
    await requestOtp(auth, input.email, h());
    const wrong = sent[0].otp === "111111" ? "222222" : "111111";
    expect(await verifyOtp(auth, { email: input.email, otp: wrong }, h())).toEqual({
      ok: false,
      message: "That code is not correct. Check the latest email and try again.",
    });
  });

  it("returns the throttle message on a quick resend", async () => {
    const { auth } = makeTestAuth();
    await registerStudent(auth, input);
    await requestOtp(auth, input.email, h());
    expect(await requestOtp(auth, input.email, h())).toEqual({ ok: false, message: "Please wait a minute before asking for another code." });
  });

  it("emails the guardian after a minor verifies", async () => {
    const { auth, sent } = makeTestAuth();
    await registerStudent(auth, { ...input, email: "kid@x.com", dateOfBirth: "2010-01-01", guardianName: "Mum", guardianEmail: "mum@x.com" });
    await requestOtp(auth, "kid@x.com", h());
    await verifyOtp(auth, { email: "kid@x.com", otp: sent[0].otp }, h());
    expect(await DevEmail.countDocuments({ to: "mum@x.com" })).toBe(1);
  });

  it("tells suspended users their account is suspended", async () => {
    const { auth, sent } = makeTestAuth();
    await registerStudent(auth, input);
    await requestOtp(auth, input.email, h());
    await mongoose.connection.db!.collection("users").updateOne({ email: input.email }, { $set: { status: "suspended" } });
    expect(await verifyOtp(auth, { email: input.email, otp: sent[0].otp }, h())).toEqual({
      ok: false,
      message: "This account is suspended. Please contact Aimers support.",
    });
  });
});
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run tests/unit/registration-schema.test.ts tests/integration/auth-flows.test.ts`
Expected: FAIL, because the modules cannot be resolved.

- [ ] **Step 3: Implement**

`lib/auth/registration-schema.ts`
```ts
import { z } from "zod";
import { ageOn } from "./age";

export const QUALIFICATIONS = ["Class 10", "Class 11", "Class 12", "12th pass", "Graduate", "Other"] as const;

const optionalText = (max: number) =>
  z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), z.string().trim().max(max).optional());

export function registrationSchema(opts: { examSlugs: string[]; today: string }) {
  const year = Number(opts.today.slice(0, 4));
  return z
    .object({
      name: z.string().trim().min(2, "Enter your full name").max(80),
      email: z.email("Enter a valid email").trim().toLowerCase(),
      mobile: z
        .string()
        .transform((v) => v.replace(/[\s-]/g, "").replace(/^(\+91|91|0)(?=\d{10}$)/, ""))
        .pipe(z.string().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number")),
      city: z.string().trim().min(2, "Enter your city").max(60),
      state: z.string().trim().min(2, "Enter your state").max(60),
      qualification: z.enum(QUALIFICATIONS, { error: "Choose your current qualification" }),
      targetExam: z.string().refine((v) => opts.examSlugs.includes(v), "Choose your target exam"),
      targetYear: z.coerce.number().int().min(year, "Choose this year or later").max(year + 4),
      coursePreference: optionalText(120),
      dateOfBirth: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter your date of birth")
        .refine((d) => {
          const age = ageOn(d, opts.today);
          return age >= 10 && age <= 70;
        }, "Enter a valid date of birth"),
      guardianName: optionalText(80),
      guardianEmail: z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), z.email("Enter a valid email").trim().toLowerCase().optional()),
      acceptTerms: z.preprocess((v) => v === "on" || v === true, z.literal(true, { error: "You must accept the terms and privacy policy" })),
    })
    .superRefine((v, ctx) => {
      if (ageOn(v.dateOfBirth, opts.today) >= 18) return;
      if (!v.guardianName) ctx.addIssue({ code: "custom", path: ["guardianName"], message: "A parent or guardian's name is required for students under 18" });
      if (!v.guardianEmail) ctx.addIssue({ code: "custom", path: ["guardianEmail"], message: "A parent or guardian's email is required for students under 18" });
      else if (v.guardianEmail === v.email) ctx.addIssue({ code: "custom", path: ["guardianEmail"], message: "Use your parent or guardian's own email" });
    });
}

export type RegistrationInput = z.output<ReturnType<typeof registrationSchema>>;
```

`lib/auth/flows.ts`
```ts
import { isAPIError } from "better-auth/api";
import type { Auth } from "./auth";
import { isMinor, todayInIndia } from "./age";
import { requestGuardianConsent } from "./guardian-consent";
import { isRole, type Role } from "./roles";
import type { RegistrationInput } from "./registration-schema";

const OTP_MESSAGES: Record<string, string> = {
  INVALID_OTP: "That code is not correct. Check the latest email and try again.",
  OTP_EXPIRED: "That code has expired. Please request a new one.",
  TOO_MANY_ATTEMPTS: "Too many wrong attempts. Please request a new code.",
};
const GENERIC = "We couldn't sign you in. Please try again.";
const SUSPENDED = "This account is suspended. Please contact Aimers support.";

/** Creates (or refreshes, if never verified) a student. The account becomes verified only after the email code. */
export async function registerStudent(auth: Auth, input: RegistrationInput, now: Date = new Date()): Promise<{ ok: true } | { ok: false; reason: "already_registered" }> {
  const ctx = await auth.$context;
  const existing = await ctx.internalAdapter.findUserByEmail(input.email);
  if (existing?.user.emailVerified) return { ok: false, reason: "already_registered" };

  const fields = {
    name: input.name,
    mobile: input.mobile,
    city: input.city,
    state: input.state,
    qualification: input.qualification,
    targetExam: input.targetExam,
    targetYear: input.targetYear,
    coursePreference: input.coursePreference ?? null,
    dateOfBirth: input.dateOfBirth,
    guardianName: input.guardianName ?? null,
    guardianEmail: input.guardianEmail ?? null,
    termsAcceptedAt: now,
  };
  if (existing) await ctx.internalAdapter.updateUser(existing.user.id, fields);
  else await ctx.internalAdapter.createUser({ ...fields, email: input.email, emailVerified: false, role: "student", status: "active" }, { method: "email-otp" });
  return { ok: true };
}

export async function requestOtp(auth: Auth, email: string, headers: Headers): Promise<{ ok: true } | { ok: false; message: string }> {
  try {
    await auth.api.sendVerificationOTP({ body: { email: email.trim().toLowerCase(), type: "sign-in" }, headers });
    return { ok: true };
  } catch (err) {
    if (isAPIError(err) && err.statusCode === 429) return { ok: false, message: err.message };
    console.error("requestOtp failed", err);
    return { ok: false, message: "We couldn't send the code. Please try again in a minute." };
  }
}

export async function verifyOtp(
  auth: Auth,
  input: { email: string; otp: string },
  headers: Headers,
): Promise<{ ok: true; role: Role; headers: Headers } | { ok: false; message: string }> {
  const email = input.email.trim().toLowerCase();
  const ctx = await auth.$context;
  const found = await ctx.internalAdapter.findUserByEmail(email);
  if ((found?.user as { status?: string } | undefined)?.status === "suspended") return { ok: false, message: SUSPENDED };

  try {
    const res = await auth.api.signInEmailOTP({ body: { email, otp: input.otp.trim() }, headers, returnHeaders: true });
    const user = res.response.user as Record<string, unknown> & { id: string; name: string };
    const role = isRole(user.role) ? user.role : "student";
    if (role === "student" && isMinor(user.dateOfBirth as string | undefined, todayInIndia()) && !user.guardianConsentAt) {
      await requestGuardianConsent({
        id: user.id,
        name: user.name,
        guardianName: user.guardianName as string | null,
        guardianEmail: user.guardianEmail as string | null,
      });
    }
    return { ok: true, role, headers: res.headers };
  } catch (err) {
    const code = isAPIError(err) ? String((err.body as { code?: string } | undefined)?.code ?? "") : "";
    return { ok: false, message: OTP_MESSAGES[code] ?? GENERIC };
  }
}
```

If `signInEmailOTP` with `returnHeaders: true` returns a different shape in 1.7, check the result type in your editor. The plugin code read on 2026-12-16 returns `{ token, user }` as the response body.

- [ ] **Step 4: Run them to verify they pass**

Run: `npx vitest run tests/unit/registration-schema.test.ts tests/integration/auth-flows.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/auth/registration-schema.ts lib/auth/flows.ts tests/unit/registration-schema.test.ts tests/integration/auth-flows.test.ts
git commit -m "feat(auth): student registration, OTP request and verification flows"
```

---

### Task 7: Session data-access layer and server actions

**Files:**
- Create: `lib/auth/session.ts`, `lib/auth/actions.ts`
- Test: covered by e2e (Task 11). These modules depend on `next/headers` and `redirect()`.

**Interfaces:**
- Consumes: `getAuth`, `clientIp` (Task 4), the flows (Task 6), `registrationSchema` (Task 6), `listExamCategories()` (step 1), `dashboardPathFor`, `safeNextPath` (Task 2), `confirmGuardianConsent` (Task 5).
- Produces:
  - `type SessionUser = { id: string; name: string; email: string; role: Role; dateOfBirth: string | null; guardianConsentAt: Date | null }`
  - `getCurrentUser(): Promise<SessionUser | null>` (deduped per request with React `cache`)
  - `requireRole(roles: Role[], path: string): Promise<SessionUser>`
  - Actions:
    - `type OtpFormState = { step: "email" | "code" | "done"; email?: string; message?: string; error?: string; fieldErrors?: Record<string, string> }`
    - `requestLoginCode(prev: OtpFormState, fd: FormData): Promise<OtpFormState>`
    - `verifyLoginCode(prev: OtpFormState, fd: FormData): Promise<OtpFormState>`. It redirects on success.
    - `submitRegistration(prev: OtpFormState, fd: FormData): Promise<OtpFormState>`
    - `signOut(): Promise<void>`
    - `confirmConsent(prev: { done: boolean; error?: string }, fd: FormData): Promise<{ done: boolean; error?: string }>`

- [ ] **Step 1: Implement `lib/auth/session.ts`**

```ts
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "./auth";
import { dashboardPathFor, isRole, type Role } from "./roles";

export type SessionUser = { id: string; name: string; email: string; role: Role; dateOfBirth: string | null; guardianConsentAt: Date | null };

/** Reads the session cookie and returns a narrow user, or null. Suspended users count as signed out. Call it only inside <Suspense>. */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  const u = session.user as typeof session.user & Record<string, unknown>;
  if (u.status === "suspended" || !isRole(u.role)) return null;
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    dateOfBirth: (u.dateOfBirth as string | null) ?? null,
    guardianConsentAt: u.guardianConsentAt ? new Date(u.guardianConsentAt as string) : null,
  };
});

/** Server-side gate. Signed-out users go to login (and come back), and users with the wrong role go to their own dashboard. */
export async function requireRole(roles: Role[], path: string): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(path)}`);
  if (!roles.includes(user.role)) redirect(dashboardPathFor(user.role));
  return user;
}
```

- [ ] **Step 2: Implement `lib/auth/actions.ts`**

```ts
"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { listExamCategories } from "@/lib/content/catalog";
import { todayInIndia } from "./age";
import { clientIp, getAuth } from "./auth";
import { registerStudent, requestOtp, verifyOtp } from "./flows";
import { confirmGuardianConsent } from "./guardian-consent";
import { registrationSchema } from "./registration-schema";
import { dashboardPathFor, safeNextPath } from "./roles";

export type OtpFormState = {
  step: "email" | "code" | "done";
  email?: string;
  message?: string;
  error?: string;
  fieldErrors?: Record<string, string>;
};

const emailSchema = z.email().trim().toLowerCase();
const otpSchema = z.string().trim().regex(/^\d{6}$/);

async function requestHeaders(): Promise<Headers> {
  return new Headers(await headers());
}

export async function requestLoginCode(_prev: OtpFormState, fd: FormData): Promise<OtpFormState> {
  const email = emailSchema.safeParse(fd.get("email"));
  if (!email.success) return { step: "email", error: "Enter a valid email address." };
  const res = await requestOtp(await getAuth(), email.data, await requestHeaders());
  if (!res.ok) return { step: fd.get("resend") ? "code" : "email", email: email.data, error: res.message };
  return { step: "code", email: email.data, message: "If an account exists for this email, we've sent a 6-digit code. It is valid for 10 minutes." };
}

export async function verifyLoginCode(prev: OtpFormState, fd: FormData): Promise<OtpFormState> {
  const email = emailSchema.safeParse(fd.get("email"));
  const otp = otpSchema.safeParse(fd.get("otp"));
  if (!email.success) return { step: "email", error: "Enter a valid email address." };
  if (!otp.success) return { step: "code", email: email.data, error: "Enter the 6-digit code from the email." };
  const res = await verifyOtp(await getAuth(), { email: email.data, otp: otp.data }, await requestHeaders());
  if (!res.ok) return { step: "code", email: email.data, error: res.message };
  redirect(safeNextPath(String(fd.get("next") ?? "")) ?? dashboardPathFor(res.role));
}

export async function submitRegistration(_prev: OtpFormState, fd: FormData): Promise<OtpFormState> {
  const categories = await listExamCategories();
  const schema = registrationSchema({ examSlugs: categories.map((c) => c.slug), today: todayInIndia() });
  const parsed = schema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) {
    const fieldErrors = Object.fromEntries(Object.entries(z.flattenError(parsed.error).fieldErrors).map(([k, v]) => [k, v?.[0] ?? "Invalid"]));
    return { step: "email", error: "Please correct the highlighted fields.", fieldErrors };
  }
  const auth = await getAuth();
  const reg = await registerStudent(auth, parsed.data);
  if (!reg.ok) return { step: "email", error: "This email is already registered. Please log in instead." };
  const sent = await requestOtp(auth, parsed.data.email, await requestHeaders());
  if (!sent.ok) return { step: "code", email: parsed.data.email, error: sent.message };
  return { step: "code", email: parsed.data.email, message: `We've sent a 6-digit code to ${parsed.data.email}. It is valid for 10 minutes.` };
}

export async function signOut(): Promise<void> {
  const auth = await getAuth();
  await auth.api.signOut({ headers: await requestHeaders() });
  redirect("/");
}

export async function confirmConsent(_prev: { done: boolean; error?: string }, fd: FormData): Promise<{ done: boolean; error?: string }> {
  const token = String(fd.get("token") ?? "");
  const ok = await confirmGuardianConsent(token, { ip: clientIp(await requestHeaders()) });
  return ok ? { done: true } : { done: false, error: "This link has expired or was already used." };
}
```

- [ ] **Step 3: Run lint and typecheck**

Run: `npm run lint && npm run typecheck`
Expected: clean.

- [ ] **Step 4: Commit**

```bash
git add lib/auth/session.ts lib/auth/actions.ts
git commit -m "feat(auth): session data-access layer and server actions"
```

---

### Task 8: Login and registration pages

**Files:**
- Create: `components/features/auth/code-step.tsx`, `components/features/auth/login-form.tsx`, `components/features/auth/registration-form.tsx`, `components/features/auth/auth-card.tsx`
- Modify: `app/(public)/login/page.tsx`, `app/(public)/register/page.tsx`
- Test: e2e in Task 11

**Interfaces:**
- Consumes: the actions and `OtpFormState` (Task 7), `QUALIFICATIONS` (Task 6), `listExamCategories()`, `isMinor`/`todayInIndia` (Task 2, for the client-side reveal of the guardian fields; the server still decides).
- Produces: the pages `/login` (h1 "Student Login") and `/register` (h1 "Create your account"), whose markup the e2e tests use:
  - Labels: "Email address", "6-digit code", "Full name", "Mobile number", "City", "State", "Current qualification", "Target exam", "Target year", "Date of birth", "Course preference (optional)", "Parent or guardian's name", "Parent or guardian's email".
  - Checkbox label: "I agree to the Terms & Conditions and Privacy Policy".
  - Buttons: "Send code", "Verify and continue", "Resend code", "Create account".

- [ ] **Step 1: Shared pieces**

`components/features/auth/auth-card.tsx`
```tsx
import type { ReactNode } from "react";
import { Container } from "@/components/ui/container";

export function AuthCard({ title, subtitle, children, wide = false }: { title: string; subtitle: string; children: ReactNode; wide?: boolean }) {
  return (
    <section data-surface="dark" className="hero-backdrop py-12 sm:py-20">
      <Container className={wide ? "max-w-3xl" : "max-w-md"}>
        <div className="rounded-3xl bg-white p-6 shadow-2xl shadow-navy-950/30 sm:p-10">
          <h1 className="text-2xl font-extrabold sm:text-3xl">{title}</h1>
          <p className="mt-2 text-slate-600">{subtitle}</p>
          <div className="mt-8">{children}</div>
        </div>
      </Container>
    </section>
  );
}
```

`components/features/auth/code-step.tsx`
```tsx
"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { requestLoginCode, verifyLoginCode, type OtpFormState } from "@/lib/auth/actions";

export function CodeStep({ email, next, notice, onChangeEmail }: { email: string; next: string; notice?: string; onChangeEmail: () => void }) {
  const [state, verify, verifying] = useActionState<OtpFormState, FormData>(verifyLoginCode, { step: "code", email });
  const [resendState, resend, resending] = useActionState<OtpFormState, FormData>(requestLoginCode, { step: "code", email });
  const error = state.error ?? resendState.error;
  const info = resendState.message ?? notice;

  return (
    <div>
      {info && <p role="status" className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{info}</p>}
      <form action={verify} className="mt-5 space-y-4">
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="next" value={next} />
        <label className="block">
          <span className="text-sm font-semibold text-navy-900">6-digit code</span>
          <input
            name="otp" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required autoFocus
            className="mt-1.5 block h-14 w-full rounded-xl border border-navy-200 px-4 text-center text-2xl font-bold tracking-[0.5em] text-navy-900 focus:border-navy-700"
          />
        </label>
        {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}
        <Button type="submit" size="lg" className="w-full" disabled={verifying}>{verifying ? "Checking…" : "Verify and continue"}</Button>
      </form>
      <div className="mt-4 flex items-center justify-between text-sm">
        <form action={resend}>
          <input type="hidden" name="email" value={email} />
          <input type="hidden" name="resend" value="1" />
          <button type="submit" disabled={resending} className="min-h-11 font-semibold text-gold-700 hover:underline">Resend code</button>
        </form>
        <button type="button" onClick={onChangeEmail} className="min-h-11 font-semibold text-slate-600 hover:underline">Use a different email</button>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: The login form and page**

`components/features/auth/login-form.tsx`
```tsx
"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { requestLoginCode, type OtpFormState } from "@/lib/auth/actions";
import { CodeStep } from "./code-step";

export function LoginForm() {
  const next = useSearchParams().get("next") ?? "";
  const [state, action, pending] = useActionState<OtpFormState, FormData>(requestLoginCode, { step: "email" });
  const [changing, setChanging] = useState(false);

  if (state.step === "code" && state.email && !changing) {
    return <CodeStep email={state.email} next={next} notice={state.message} onChangeEmail={() => setChanging(true)} />;
  }
  return (
    <form action={(fd) => { setChanging(false); return action(fd); }} className="space-y-4">
      <label className="block">
        <span className="text-sm font-semibold text-navy-900">Email address</span>
        <input name="email" type="email" autoComplete="email" required defaultValue={state.email} className="mt-1.5 block h-12 w-full rounded-xl border border-navy-200 px-4 text-navy-900" />
      </label>
      {state.error && <p role="alert" className="text-sm font-medium text-red-700">{state.error}</p>}
      <Button type="submit" size="lg" className="w-full" disabled={pending}>{pending ? "Sending…" : "Send code"}</Button>
      <p className="text-center text-sm text-slate-600">
        New to Aimers? <Link href="/register" className="font-semibold text-gold-700 hover:underline">Create an account</Link>
      </p>
    </form>
  );
}
```

`app/(public)/login/page.tsx`
```tsx
import { Suspense } from "react";
import { AuthCard } from "@/components/features/auth/auth-card";
import { LoginForm } from "@/components/features/auth/login-form";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: "Student Login", path: "/login", noIndex: true });

export default function LoginPage() {
  return (
    <AuthCard title="Student Login" subtitle="Enter your email and we'll send you a 6-digit code. No password needed.">
      <Suspense fallback={<div className="h-40" />}>
        <LoginForm />
      </Suspense>
    </AuthCard>
  );
}
```

- [ ] **Step 3: The registration form and page**

`components/features/auth/registration-form.tsx`
```tsx
"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { submitRegistration, type OtpFormState } from "@/lib/auth/actions";
import { isMinor, todayInIndia } from "@/lib/auth/age";
import { QUALIFICATIONS } from "@/lib/auth/registration-schema";
import { CodeStep } from "./code-step";

type Option = { value: string; label: string };
const input = "mt-1.5 block h-12 w-full rounded-xl border border-navy-200 bg-white px-4 text-navy-900";

function Field({ label, name, error, children }: { label: string; name: string; error?: string; children: React.ReactNode }) {
  return (
    <label className="block" htmlFor={name}>
      <span className="text-sm font-semibold text-navy-900">{label}</span>
      {children}
      {error && <span id={`${name}-error`} className="mt-1 block text-sm text-red-700">{error}</span>}
    </label>
  );
}

export function RegistrationForm({ exams, years }: { exams: Option[]; years: number[] }) {
  const [state, action, pending] = useActionState<OtpFormState, FormData>(submitRegistration, { step: "email" });
  const [dob, setDob] = useState("");
  const [restart, setRestart] = useState(false);
  const fe = state.fieldErrors ?? {};
  const minor = isMinor(dob || null, todayInIndia());

  if (state.step === "code" && state.email && !restart) {
    return <CodeStep email={state.email} next="" notice={state.message} onChangeEmail={() => setRestart(true)} />;
  }
  const a = (name: string) => ({ id: name, name, "aria-invalid": !!fe[name] || undefined, "aria-describedby": fe[name] ? `${name}-error` : undefined });

  return (
    <form action={(fd) => { setRestart(false); return action(fd); }} className="grid gap-4 sm:grid-cols-2">
      <Field label="Full name" name="name" error={fe.name}><input {...a("name")} autoComplete="name" required className={input} /></Field>
      <Field label="Email address" name="email" error={fe.email}><input {...a("email")} type="email" autoComplete="email" required className={input} /></Field>
      <Field label="Mobile number" name="mobile" error={fe.mobile}><input {...a("mobile")} type="tel" inputMode="tel" autoComplete="tel-national" required className={input} /></Field>
      <Field label="Date of birth" name="dateOfBirth" error={fe.dateOfBirth}><input {...a("dateOfBirth")} type="date" required value={dob} onChange={(e) => setDob(e.target.value)} className={input} /></Field>
      <Field label="City" name="city" error={fe.city}><input {...a("city")} autoComplete="address-level2" required className={input} /></Field>
      <Field label="State" name="state" error={fe.state}><input {...a("state")} autoComplete="address-level1" defaultValue="Punjab" required className={input} /></Field>
      <Field label="Current qualification" name="qualification" error={fe.qualification}>
        <select {...a("qualification")} required defaultValue="" className={input}>
          <option value="" disabled>Choose…</option>
          {QUALIFICATIONS.map((q) => <option key={q}>{q}</option>)}
        </select>
      </Field>
      <Field label="Target exam" name="targetExam" error={fe.targetExam}>
        <select {...a("targetExam")} required defaultValue="" className={input}>
          <option value="" disabled>Choose…</option>
          {exams.map((e) => <option key={e.value} value={e.value}>{e.label}</option>)}
        </select>
      </Field>
      <Field label="Target year" name="targetYear" error={fe.targetYear}>
        <select {...a("targetYear")} required defaultValue={String(years[1] ?? years[0])} className={input}>
          {years.map((y) => <option key={y}>{y}</option>)}
        </select>
      </Field>
      <Field label="Course preference (optional)" name="coursePreference" error={fe.coursePreference}><input {...a("coursePreference")} className={input} /></Field>

      {minor && (
        <fieldset className="grid gap-4 rounded-2xl border border-gold-300 bg-gold-50 p-4 sm:col-span-2 sm:grid-cols-2">
          <legend className="px-1 text-sm font-bold text-navy-900">Parent or guardian (required for students under 18)</legend>
          <p className="text-sm text-slate-700 sm:col-span-2">We'll email them a link to confirm your account. You can browse and use free content now; buying a course needs their confirmation.</p>
          <Field label="Parent or guardian's name" name="guardianName" error={fe.guardianName}><input {...a("guardianName")} required className={input} /></Field>
          <Field label="Parent or guardian's email" name="guardianEmail" error={fe.guardianEmail}><input {...a("guardianEmail")} type="email" required className={input} /></Field>
        </fieldset>
      )}

      <label className="flex items-start gap-3 sm:col-span-2">
        <input name="acceptTerms" type="checkbox" required className="mt-1 h-5 w-5 accent-navy-900" aria-invalid={!!fe.acceptTerms || undefined} />
        <span className="text-sm text-slate-700">
          I agree to the <Link href="/terms" className="font-semibold text-gold-700 underline">Terms & Conditions</Link> and{" "}
          <Link href="/privacy" className="font-semibold text-gold-700 underline">Privacy Policy</Link>
        </span>
      </label>
      {fe.acceptTerms && <p className="text-sm text-red-700 sm:col-span-2">{fe.acceptTerms}</p>}
      {state.error && <p role="alert" className="text-sm font-medium text-red-700 sm:col-span-2">{state.error}</p>}
      <div className="sm:col-span-2">
        <Button type="submit" size="lg" className="w-full" disabled={pending}>{pending ? "Creating account…" : "Create account"}</Button>
        <p className="mt-4 text-center text-sm text-slate-600">Already registered? <Link href="/login" className="font-semibold text-gold-700 hover:underline">Log in</Link></p>
      </div>
    </form>
  );
}
```

The accessible name of the checkbox comes from its wrapping label: "I agree to the Terms & Conditions and Privacy Policy".

`app/(public)/register/page.tsx`
```tsx
import { AuthCard } from "@/components/features/auth/auth-card";
import { RegistrationForm } from "@/components/features/auth/registration-form";
import { listExamCategories } from "@/lib/content/catalog";
import { buildMetadata } from "@/lib/seo";
import { CopyrightYearValue } from "@/components/brand/copyright-year";

export const metadata = buildMetadata({ title: "Register", path: "/register", noIndex: true });

export default async function RegisterPage() {
  const categories = await listExamCategories();
  const year = await CopyrightYearValue();
  return (
    <AuthCard wide title="Create your account" subtitle="Register in a minute. We'll verify your email with a 6-digit code.">
      <RegistrationForm exams={categories.map((c) => ({ value: c.slug, label: c.name }))} years={[0, 1, 2, 3].map((n) => year + n)} />
    </AuthCard>
  );
}
```

`new Date()` is not allowed while a page is prerendered outside a cache. Add a cached helper to `components/brand/copyright-year.tsx`:
```tsx
export async function CopyrightYearValue(): Promise<number> {
  "use cache";
  cacheLife("days");
  return new Date().getFullYear();
}
```
Then change the existing `CopyrightYear` component to render `{await CopyrightYearValue()}`.

- [ ] **Step 4: Check by hand**

Run the dev server: `node --import tsx scripts/e2e-server.ts`.
1. Open `/register` and fill in the form with an adult date of birth.
2. Get the code from `GET /api/dev/outbox?to=<email>` or from the server log, then enter it.
3. You should land on `/student`. That page returns 404 until Task 10, which is expected at this point.

- [ ] **Step 5: Lint, typecheck, commit**

```bash
npm run lint && npm run typecheck
git add components/features/auth components/brand/copyright-year.tsx "app/(public)/login" "app/(public)/register"
git commit -m "feat(auth): login and registration pages with code step"
```

---

### Task 9: Guardian consent page

**Files:**
- Create: `app/(public)/guardian-consent/[token]/page.tsx`, `components/features/auth/consent-form.tsx`

**Interfaces:**
- Consumes: `getConsentRequest` (Task 5), `confirmConsent` (Task 7).
- Produces: the `/guardian-consent/<token>` page:
  - For a valid token: the h1 "Confirm your child's account" and a "I give my consent" button. After confirming, a status message reads "Thank you".
  - For an invalid token: the h1 "This link is no longer valid".
  - Opening the page (a GET request) never changes anything, so email link scanners cannot confirm on the guardian's behalf.

- [ ] **Step 1: Implement**

`components/features/auth/consent-form.tsx`
```tsx
"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { confirmConsent } from "@/lib/auth/actions";

export function ConsentForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(confirmConsent, { done: false });
  if (state.done) return <p role="status" className="rounded-xl bg-emerald-50 p-4 font-semibold text-emerald-800">Thank you. Your consent has been recorded.</p>;
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="token" value={token} />
      {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      <Button type="submit" size="lg" className="w-full" disabled={pending}>I give my consent</Button>
    </form>
  );
}
```

`app/(public)/guardian-consent/[token]/page.tsx`
```tsx
import { Suspense } from "react";
import { AuthCard } from "@/components/features/auth/auth-card";
import { ConsentForm } from "@/components/features/auth/consent-form";
import { getConsentRequest } from "@/lib/auth/guardian-consent";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: "Guardian consent", path: "/guardian-consent", noIndex: true });

async function Consent({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const req = await getConsentRequest(token);
  if (!req) {
    return (
      <AuthCard title="This link is no longer valid" subtitle="It may have expired or already been used. Ask your child to contact Aimers support for a new link.">
        <span />
      </AuthCard>
    );
  }
  return (
    <AuthCard title="Confirm your child's account" subtitle={`Dear ${req.guardianName}, ${req.studentName} has registered on Aimers and named you as their parent or guardian.`}>
      <div className="space-y-4 text-sm text-slate-700">
        <p>By confirming, you agree that {req.studentName} may use Aimers, including buying courses, and that we may process their details as described in our <a href="/privacy" className="font-semibold text-gold-700 underline">Privacy Policy</a>.</p>
        <ConsentForm token={token} />
      </div>
    </AuthCard>
  );
}

export default function GuardianConsentPage({ params }: PageProps<"/guardian-consent/[token]">) {
  return (
    <Suspense fallback={<div className="min-h-[60vh]" />}>
      <Consent params={params} />
    </Suspense>
  );
}
```

If the build reports that this dynamic segment must define `generateStaticParams` with Cache Components, add `export async function generateStaticParams() { return [{ token: "__placeholder__" }]; }`. Keep the `Suspense` wrapper, since tokens are never known at build time.

- [ ] **Step 2: Lint, typecheck, commit**

```bash
npm run lint && npm run typecheck
git add "app/(public)/guardian-consent" components/features/auth/consent-form.tsx
git commit -m "feat(auth): guardian consent confirmation page"
```

---

### Task 10: Dashboard shells for students, teachers and admins

**Files:**
- Create: `components/dashboard/dashboard-shell.tsx`, `components/dashboard/user-menu.tsx`, `components/dashboard/coming-soon-grid.tsx`, `app/student/layout.tsx`, `app/student/page.tsx`, `app/teacher/layout.tsx`, `app/teacher/page.tsx`, `app/admin/layout.tsx`, `app/admin/page.tsx`

**Interfaces:**
- Consumes: `requireRole`, `getCurrentUser` (Task 7), `signOut` (Task 7), `needsGuardianConsent`, `todayInIndia` (Task 2), `Logo`.
- Produces: the protected pages `/student`, `/teacher` and `/admin`. Each has an h1 that starts with "Welcome, {first name}", a "Sign out" button, and noindex metadata.
  - The student page shows a notice that reads "Waiting for your parent or guardian's confirmation" when consent is needed.

- [ ] **Step 1: The shared shell**

`components/dashboard/dashboard-shell.tsx`
```tsx
import { Suspense, type ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { Container } from "@/components/ui/container";
import { UserMenu } from "./user-menu";

export function DashboardShell({ area, children }: { area: string; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-navy-50/60">
      <header className="sticky top-0 z-40 border-b border-navy-100 bg-white/95 backdrop-blur">
        <Container className="flex h-16 items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Logo />
            <span className="hidden rounded-full bg-navy-50 px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-navy-700 sm:inline">{area}</span>
          </div>
          <Suspense fallback={<span className="h-10 w-24" />}>
            <UserMenu />
          </Suspense>
        </Container>
      </header>
      <main id="main">
        <Container className="py-8 sm:py-12">
          <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-white" />}>{children}</Suspense>
        </Container>
      </main>
    </div>
  );
}
```

`components/dashboard/user-menu.tsx`
```tsx
import { LogOut } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { signOut } from "@/lib/auth/actions";

export async function UserMenu() {
  const user = await getCurrentUser();
  if (!user) return null;
  return (
    <form action={signOut} className="flex items-center gap-3">
      <span className="hidden text-sm font-medium text-slate-700 sm:inline">{user.name}</span>
      <button type="submit" className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-navy-900 hover:bg-navy-50">
        <LogOut className="h-4 w-4" /> Sign out
      </button>
    </form>
  );
}
```

`components/dashboard/coming-soon-grid.tsx`
```tsx
import type { LucideIcon } from "lucide-react";

export function ComingSoonGrid({ items }: { items: { title: string; description: string; icon: LucideIcon }[] }) {
  return (
    <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map(({ title, description, icon: Icon }) => (
        <li key={title} className="rounded-2xl border border-navy-100 bg-white p-5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold-50 text-gold-700"><Icon className="h-5 w-5" /></span>
          <h2 className="mt-3 text-base font-bold">{title}</h2>
          <p className="mt-1 text-sm text-slate-600">{description}</p>
          <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-slate-500">Coming soon</p>
        </li>
      ))}
    </ul>
  );
}
```

- [ ] **Step 2: The student area**

`app/student/layout.tsx`
```tsx
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: "Student dashboard", path: "/student", noIndex: true });

export default function StudentLayout({ children }: LayoutProps<"/student">) {
  return <DashboardShell area="Student">{children}</DashboardShell>;
}
```

`app/student/page.tsx`
```tsx
import { BookOpen, CalendarClock, ClipboardCheck, FileText, Receipt, UserRound } from "lucide-react";
import { ComingSoonGrid } from "@/components/dashboard/coming-soon-grid";
import { needsGuardianConsent, todayInIndia } from "@/lib/auth/age";
import { requireRole } from "@/lib/auth/session";

export default async function StudentHome() {
  const user = await requireRole(["student"], "/student");
  const waiting = needsGuardianConsent({ role: user.role, dateOfBirth: user.dateOfBirth, guardianConsentAt: user.guardianConsentAt }, todayInIndia());
  return (
    <>
      <h1 className="text-3xl font-extrabold">Welcome, {user.name.split(" ")[0]}</h1>
      <p className="mt-2 text-slate-600">This is your Aimers dashboard. Your courses, classes and tests will appear here.</p>
      {waiting && (
        <p role="status" className="mt-6 rounded-2xl border border-gold-300 bg-gold-50 p-4 text-sm text-navy-900">
          <strong>Waiting for your parent or guardian's confirmation.</strong> We've emailed them a link. You can explore free content now; buying a course needs their confirmation.
        </p>
      )}
      <ComingSoonGrid
        items={[
          { title: "My courses", description: "Your enrolled courses and their validity.", icon: BookOpen },
          { title: "Live classes", description: "Your timetable and Join links.", icon: CalendarClock },
          { title: "Tests & results", description: "Chapter-wise and full-length tests.", icon: ClipboardCheck },
          { title: "Study material", description: "Notes and previous-year papers.", icon: FileText },
          { title: "Payments", description: "Payment history and receipts.", icon: Receipt },
          { title: "Profile", description: "Your details and preferences.", icon: UserRound },
        ]}
      />
    </>
  );
}
```

- [ ] **Step 3: The teacher and admin areas**

Use the same shape as the student area:
- **Teacher:** `area="Teacher"`, metadata title "Teacher dashboard", path `/teacher`, `requireRole(["teacher"], "/teacher")`. Cards: "My batches" (Users), "Question bank" (Library), "Study material" (FileText), "Tests" (ClipboardCheck).
- **Admin:** `area="Admin"`, metadata title "Admin dashboard", path `/admin`, `requireRole(["admin"], "/admin")`. Cards: "Courses & batches" (BookOpen), "Students" (Users), "Payments" (Receipt), "Live classes" (CalendarClock), "Website content" (LayoutTemplate), "Enquiries" (Inbox).

Write each file out in full. For example, `app/admin/page.tsx`:
```tsx
import { BookOpen, CalendarClock, Inbox, LayoutTemplate, Receipt, Users } from "lucide-react";
import { ComingSoonGrid } from "@/components/dashboard/coming-soon-grid";
import { requireRole } from "@/lib/auth/session";

export default async function AdminHome() {
  const user = await requireRole(["admin"], "/admin");
  return (
    <>
      <h1 className="text-3xl font-extrabold">Welcome, {user.name.split(" ")[0]}</h1>
      <p className="mt-2 text-slate-600">Manage Aimers from here. These sections arrive in the next build steps.</p>
      <ComingSoonGrid
        items={[
          { title: "Courses & batches", description: "Catalogue, prices and batches.", icon: BookOpen },
          { title: "Students", description: "Accounts, enrolments and consent.", icon: Users },
          { title: "Payments", description: "Online and offline payments.", icon: Receipt },
          { title: "Live classes", description: "Schedule classes and Meet links.", icon: CalendarClock },
          { title: "Website content", description: "Homepage, FAQs and resources.", icon: LayoutTemplate },
          { title: "Enquiries", description: "Admission and course enquiries.", icon: Inbox },
        ]}
      />
    </>
  );
}
```

- [ ] **Step 4: Check the build validation**

Run: `npm run typecheck && npx next build`. The build needs `MONGODB_URI`, so use the scratchpad build-check approach from step 1: an in-memory Mongo, seed, then `next build`.
Expected: `/student`, `/teacher` and `/admin` build as dynamic or partially prerendered with no "uncached data outside Suspense" errors. If validation flags a route, add `export const instant = false` to that page, as the Cache Components auth guide allows, and note it in the commit.

- [ ] **Step 5: Commit**

```bash
git add components/dashboard app/student app/teacher app/admin
git commit -m "feat(auth): role-gated student, teacher and admin dashboard shells"
```

---

### Task 11: Seeded accounts, end-to-end tests and documentation

**Files:**
- Create: `lib/seed/seed-users.ts`, `tests/integration/seed-users.test.ts`, `tests/e2e/auth.spec.ts`, `tests/e2e/helpers/outbox.ts`
- Modify: `scripts/seed.ts`, `scripts/e2e-server.ts`, `tests/e2e/routes.ts`, `README.md`, `.env.example`

**Interfaces:**
- Consumes: `createAuth` (Task 4), `writeAudit` (Task 5).
- Produces: `seedUser(opts: { email: string; name: string; role: Role }): Promise<"created" | "updated" | "unchanged">`.

- [ ] **Step 1: Write the failing test**

```ts
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { seedUser } from "@/lib/seed/seed-users";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

describe("seedUser", () => {
  it("creates a verified admin once and is idempotent", async () => {
    expect(await seedUser({ email: "Admin@X.com", name: "Admin", role: "admin" })).toBe("created");
    expect(await seedUser({ email: "admin@x.com", name: "Admin", role: "admin" })).toBe("unchanged");
    const u = await mongoose.connection.db!.collection("users").findOne({ email: "admin@x.com" });
    expect(u).toMatchObject({ role: "admin", emailVerified: true, status: "active" });
  });

  it("promotes an existing user to the requested role", async () => {
    await seedUser({ email: "t@x.com", name: "T", role: "student" });
    expect(await seedUser({ email: "t@x.com", name: "T", role: "teacher" })).toBe("updated");
  });
});
```

- [ ] **Step 2: Run it to verify it fails, then implement**

`lib/seed/seed-users.ts`
```ts
import mongoose from "mongoose";
import { createAuth } from "@/lib/auth/auth";
import type { Role } from "@/lib/auth/roles";
import { writeAudit } from "@/lib/audit/write-audit";

/** Creates or promotes a verified account. Assumes connectDB() was called. Used for the first admin and e2e accounts. */
export async function seedUser(opts: { email: string; name: string; role: Role }): Promise<"created" | "updated" | "unchanged"> {
  const auth = createAuth({ db: mongoose.connection.db!, sendOtp: async () => {}, nextjs: false, secret: process.env.BETTER_AUTH_SECRET ?? "seed-only-secret-seed-only-secret-123" });
  const ctx = await auth.$context;
  const email = opts.email.trim().toLowerCase();
  const existing = await ctx.internalAdapter.findUserByEmail(email);
  if (!existing) {
    const user = await ctx.internalAdapter.createUser({ email, name: opts.name, emailVerified: true, role: opts.role, status: "active" }, { method: "admin" });
    await writeAudit({ actorId: null, actorRole: "system", action: "user.seeded", targetType: "user", targetId: user.id, meta: { role: opts.role } });
    return "created";
  }
  const u = existing.user as typeof existing.user & { role?: string };
  if (u.role === opts.role && u.emailVerified) return "unchanged";
  await ctx.internalAdapter.updateUser(u.id, { role: opts.role, emailVerified: true });
  await writeAudit({ actorId: null, actorRole: "system", action: "user.role_set", targetType: "user", targetId: u.id, meta: { role: opts.role } });
  return "updated";
}
```

Run: `npx vitest run tests/integration/seed-users.test.ts`
Expected: PASS.

- [ ] **Step 3: Wire the seeding into the scripts**

In `scripts/seed.ts`, after `seed(...)`:
```ts
  if (process.env.SEED_ADMIN_EMAIL) {
    const result = await seedUser({ email: process.env.SEED_ADMIN_EMAIL, name: process.env.SEED_ADMIN_NAME || "Aimers Admin", role: "admin" });
    console.log(`Admin ${process.env.SEED_ADMIN_EMAIL}: ${result}`);
  }
```
Add `import { seedUser } from "@/lib/seed/seed-users";`.

In `scripts/e2e-server.ts`:
1. After `seed(...)`, add:
   ```ts
   await seedUser({ email: "admin@example.com", name: "Aimers Admin", role: "admin" });
   await seedUser({ email: "teacher@example.com", name: "Test Teacher", role: "teacher" });
   await seedUser({ email: "teacher2@example.com", name: "Second Teacher", role: "teacher" }); // used only by the wrong-code test
   ```
2. Add `BETTER_AUTH_SECRET: "e2e-secret-e2e-secret-e2e-secret-1234"`, `BETTER_AUTH_URL: "http://localhost:3100"` and `OTP_IP_HOURLY_LIMIT: "100000"` to the child `env`.
3. Delete `SMTP_USER` and `SMTP_PASS` from the env passed to the child, so emails go to the outbox: `const { SMTP_USER, SMTP_PASS, ...rest } = process.env;`, then spread `rest`.

Append to `.env.example`:
```
# Optional: npm run seed creates (or promotes) this account as the first admin
SEED_ADMIN_EMAIL=
SEED_ADMIN_NAME=
```

- [ ] **Step 4: Write the end-to-end tests**

`tests/e2e/helpers/outbox.ts`
```ts
import { expect, type APIRequestContext } from "@playwright/test";

export async function latestEmail(request: APIRequestContext, to: string, after: Date): Promise<{ subject: string; text: string }> {
  let found: { subject: string; text: string; sentAt: string } | null = null;
  await expect
    .poll(async () => {
      const res = await request.get(`/api/dev/outbox?to=${encodeURIComponent(to)}`);
      if (!res.ok()) return false;
      found = await res.json();
      return new Date(found!.sentAt) >= after;
    }, { timeout: 15_000 })
    .toBe(true);
  return found!;
}

export async function latestCode(request: APIRequestContext, to: string, after: Date): Promise<string> {
  const email = await latestEmail(request, to, after);
  return email.text.match(/\b(\d{6})\b/)![1];
}
```

`tests/e2e/auth.spec.ts`
```ts
import { expect, test, type Page } from "@playwright/test";
import { latestCode, latestEmail } from "./helpers/outbox";

test.describe.configure({ mode: "serial" });

const unique = (p: string, project: string) => `${p}-${project}-${Date.now()}@example.com`.toLowerCase();

async function login(page: Page, email: string, next?: string) {
  const since = new Date(Date.now() - 1000);
  await page.goto(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Send code" }).click();
  await expect(page.getByLabel("6-digit code")).toBeVisible();
  await page.getByLabel("6-digit code").fill(await latestCode(page.request, email, since));
  await page.getByRole("button", { name: "Verify and continue" }).click();
}

async function fillRegistration(page: Page, email: string, dob: string) {
  await page.goto("/register");
  await page.getByLabel("Full name").fill("Asha Rani");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Mobile number").fill("9876543210");
  await page.getByLabel("Date of birth").fill(dob);
  await page.getByLabel("City").fill("Ludhiana");
  await page.getByLabel("Current qualification").selectOption("12th pass");
  await page.getByLabel("Target exam").selectOption({ label: "PAU CET" });
  await page.getByLabel(/I agree to the Terms/).check();
}

test("an adult registers with an email code and lands on the student dashboard", async ({ page }, info) => {
  const email = unique("adult", info.project.name);
  const since = new Date(Date.now() - 1000);
  await fillRegistration(page, email, "2004-04-04");
  await expect(page.getByLabel("Parent or guardian's name")).toHaveCount(0);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByLabel("6-digit code").fill(await latestCode(page.request, email, since));
  await page.getByRole("button", { name: "Verify and continue" }).click();
  await expect(page).toHaveURL(/\/student$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Welcome, Asha");

  // A student cannot open the admin area
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/student$/);

  // Sign out, then the dashboard needs login again
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/student");
  await expect(page).toHaveURL(/\/login\?next=%2Fstudent$/);
});

test("a minor needs guardian details and the guardian can confirm by email", async ({ page }, info) => {
  const email = unique("minor", info.project.name);
  const guardian = unique("guardian", info.project.name);
  const since = new Date(Date.now() - 1000);
  await fillRegistration(page, email, "2011-02-02");
  await page.getByLabel("Parent or guardian's name").fill("Sunita Rani");
  await page.getByLabel("Parent or guardian's email").fill(guardian);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByLabel("6-digit code").fill(await latestCode(page.request, email, since));
  await page.getByRole("button", { name: "Verify and continue" }).click();
  await expect(page.getByText("Waiting for your parent or guardian's confirmation")).toBeVisible();

  const mail = await latestEmail(page.request, guardian, since);
  const link = mail.text.match(/https?:\/\/\S+\/guardian-consent\/\S+/)![0];
  await page.goto(new URL(link).pathname);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Confirm your child's account");
  await page.getByRole("button", { name: "I give my consent" }).click();
  await expect(page.getByRole("status")).toContainText("Thank you");

  await page.goto("/student");
  await expect(page.getByText("Waiting for your parent or guardian's confirmation")).toHaveCount(0);
});

test("a wrong code shows a helpful error", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "teacher2@ is shared; the 60-second resend gap applies per email");
  const since = new Date(Date.now() - 1000);
  await page.goto("/login");
  await page.getByLabel("Email address").fill(`teacher2@example.com`);
  await page.getByRole("button", { name: "Send code" }).click();
  const real = await latestCode(page.request, "teacher2@example.com", since);
  await page.getByLabel("6-digit code").fill(real === "123456" ? "654321" : "123456");
  await page.getByRole("button", { name: "Verify and continue" }).click();
  await expect(page.getByRole("alert")).toHaveText("That code is not correct. Check the latest email and try again.");
});

test("admins and teachers land on their own dashboards and next= is honoured", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "one run is enough: shared seeded accounts are throttled per email");
  await login(page, "admin@example.com", "/admin");
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Welcome, Aimers");
  await page.getByRole("button", { name: "Sign out" }).click();

  await login(page, "teacher@example.com");
  await expect(page).toHaveURL(/\/teacher$/);
});

test("signed-out visitors are sent to login with next", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login\?next=%2Fadmin$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Student Login");
});
```

In `tests/e2e/routes.ts`, update the register heading to `/create your account/i`.

The "wrong code" test runs in both Playwright projects against `teacher2@example.com`, so its second run can hit the 60-second resend gap. Skip that test outside `desktop` with the same `test.skip(info.project.name !== "desktop", …)` line. The adult and minor tests use unique emails per project, so they run on both.

- [ ] **Step 5: Run everything**

Run: `npm run lint && npm run typecheck && npm test && npm run test:e2e`
Expected: everything passes. Stop any manually started dev server on port 3100 first, so Playwright starts a fresh one with the new env.

- [ ] **Step 6: Document**

In `README.md`, add an "Accounts and login" section that covers:
- **Logging in locally without Gmail:** codes appear in the server log and at `/api/dev/outbox?to=you@example.com`.
- **Setting up Gmail SMTP:**
  1. Turn on 2-Step Verification for the Gmail account.
  2. Create an App Password under Google Account → Security → App passwords.
  3. Set `SMTP_USER`, `SMTP_PASS` and `EMAIL_FROM`.
- **The first admin:** set `SEED_ADMIN_EMAIL` and `SEED_ADMIN_NAME`, then run `npm run seed`.
- **Netlify environment variables:** add `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` (the site URL), `SMTP_USER`, `SMTP_PASS` and `EMAIL_FROM`.
- **Under-18 consent:** describe the guardian-consent flow, and note that the policy wording still needs a legal check.

- [ ] **Step 7: Commit**

```bash
git add lib/seed/seed-users.ts scripts tests README.md .env.example
git commit -m "feat(auth): seeded admin, end-to-end auth tests and setup docs"
```

---

## Self-review

**Spec coverage (§6.2, §4, §5.1, §8, §11 step 2):**
- OTP rules (6 digits, 10 minutes, hashed, 5 tries, 60 s gap, 10 per hour, IP limit): Tasks 3, 4 and 6.
- Registration fields and terms consent: Tasks 6 and 8.
- Login, with the session cookie redirecting to the role's dashboard: Tasks 7 and 8.
- Admin-created accounts: the underlying `seedUser`/`createUser` path exists. The admin screen to create students is in step 4 (admin student management), as the spec orders it.
- Under-18 guardian details, the confirmation link and the consent time: Tasks 5, 6 and 9.
- The purchase block until consent: `needsGuardianConsent()` is exported (Task 2). It is enforced at checkout in step 4.
- Admin can record consent manually: `recordGuardianConsentByAdmin` (Task 5). Its UI comes in step 4.
- Role guards on the server for every page and action: `requireRole` (Task 7) and the dashboard pages (Task 10).
- Suspended users: the session-create hook (Task 4) and `getCurrentUser` treating them as signed out (Task 7). The admin "suspend" button comes in step 4; it must call `internalAdapter.deleteSessions`/`revokeSessions` too.
- Audit log: Task 5, used by the consent functions and seeding.
- First admin user in the seed: Task 11.
- Student, teacher and admin layouts as empty shells: Task 10.

**Placeholder scan:** none found. Task 10 Step 3 describes the teacher files by their differences from the student files, then gives a full worked example (the admin page). The teacher page is the same pattern with the listed values.

**Type consistency:**
- `Role`, `dashboardPathFor`, `safeNextPath`, `OtpFormState`, `RegistrationInput`, `Auth` and `SessionUser` are each defined once and used with the same names.
- `verifyOtp` returns `role`, which `verifyLoginCode` uses.
- `requestOtp` returns `{ ok, message }`, which both actions use.
