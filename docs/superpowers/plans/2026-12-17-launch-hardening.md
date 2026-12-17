# Step 10: Notifications and Launch Hardening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Finish the remaining Phase 1 notifications and make the app ready for real students: an email queue under Gmail's daily limit, one scheduler for all timed jobs, expiry reminders, nightly backups, error reporting, security headers, a load-test kit and a launch checklist.

**Architecture:** Bulk emails go into an `emailqueues` collection. A single cron route (`POST /api/cron/tick`, protected by `CRON_SECRET`) is called every 5 minutes by one Netlify scheduled function (`netlify/functions/scheduler.mts`). Each tick sweeps expired exam attempts, sends queued email within a time budget and a daily cap, and once a day (India time) runs the daily jobs: expiry reminders, marking expired enrolments, and the backup export. Backup export works one collection per tick so every call stays inside a serverless function's time limit. Errors are reported through Next's `instrumentation.ts` `onRequestError` hook and a small browser error endpoint, sent to Sentry over its HTTP envelope API when `SENTRY_DSN` is set (no SDK). Everything works without the client's keys: no SMTP means the dev outbox, no R2 means backups go to the local storage folder in development and are skipped (with a log line) in production, and no DSN means errors are only logged.

**Tech Stack:** Next.js 16.5.2 (App Router, cacheComponents), Mongoose 9, nodemailer, aws4fetch (R2), fflate (gzip), bson EJSON, Vitest + mongodb-memory-server, Playwright, k6 (load test, run by hand).

**Spec:** docs/superpowers/specs/2026-12-16-aimers-platform-design.md (§6.12 Notifications, §8 Security, §9 Reliability, §10 Testing, §11 step 10)

## Global Constraints

- All money, deadlines and access checks stay on the server. No new client-side trust.
- Gmail limit is about 500 recipients a day. Queued (bulk) mail has a daily cap, default `EMAIL_DAILY_CAP=300`, leaving room for OTP and payment emails, which are still sent straight away.
- Days are counted in India time (Asia/Kolkata), for the daily cap and the daily jobs.
- Secrets only in env vars: `CRON_SECRET`, `SENTRY_DSN`, `R2_*`, `SMTP_*`. Nothing secret in git.
- Lint rules: no `Date.now()` in render, no ref access in render, no reassigned variables in render, escaped apostrophes.
- Every new user-facing string in plain English; no emoji.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

---

### Task 1: Email queue, scheduler tick and the remaining notifications

**Files:**
- Create: `lib/db/models/email-queue.ts`, `lib/db/models/job-run.ts`, `lib/email/queue.ts`, `lib/jobs/daily.ts`, `lib/jobs/tick.ts`, `lib/jobs/day.ts`, `lib/exams/notify.ts`, `app/api/cron/tick/route.ts`, `netlify/functions/scheduler.mts`, `lib/cron-auth.ts`
- Modify: `lib/db/models/index.ts`, `lib/db/models/enrolment.ts` (add `expiryReminderFor: Date | null`), `lib/email/templates.ts` (welcomeEmail, testPublishedEmail, expiryReminderEmail), `lib/classes/notify.ts` (queue instead of direct sends), `lib/exams/builder.ts` (`publishTest` notifies), `lib/auth/flows.ts` (welcome on first verification), `lib/payments/checkout.ts` (rate limit: 20 orders per student per hour)
- Remove: `app/api/cron/exam-sweep/route.ts`, `netlify/functions/exam-sweep.mts` (folded into the tick)
- Test: `tests/integration/email-queue.test.ts`, `tests/integration/daily-jobs.test.ts`, `tests/unit/job-day.test.ts`; update `tests/integration/exams-attempts.test.ts` (cron auth now on `/api/cron/tick`)

**Interfaces:**
- `enqueueEmails(items: Array<OutgoingEmail & { kind: EmailKind }>): Promise<number>`, where `EmailKind = "welcome" | "class_change" | "test_published" | "expiry_reminder"`
- `drainEmailQueue(opts?: { budgetMs?: number; cap?: number; now?: Date }): Promise<{ sent: number; failed: number; capped: boolean }>`. Claims one email at a time (`queued` → `sending` with `lockedUntil`), so two overlapping ticks never send the same email. A failure is retried up to 3 times with 5, 15 and 60 minute waits, then marked `failed` and logged.
- `indiaDay(now: Date): string` (YYYY-MM-DD) and `startOfIndiaDay(now: Date): Date`
- `runDailyJobs(now: Date): Promise<DailyResult>`. Guarded by a `jobruns` document per day, `{ key: "daily:<day>", done: string[] }`, so each job runs once a day even with overlapping ticks. Jobs: `expiryReminders` (active enrolments ending within 7 days whose `expiryReminderFor` is not their current `validUntil`), `markExpired` (active and `validUntil <= now` → `expired`).
- `runTick(now?: Date): Promise<{ finalised: number; emails: {...}; daily: ...; backup: ... }>`. Step order: sweep, daily jobs, backup step (Task 2), drain email. Each step is wrapped so one failure doesn't stop the others; failures are logged and reported (Task 3).
- `checkCronAuth(req: Request): Response | null` (503 when unset, 401 when wrong, null when OK)
- `notifyTestPublished(test: { _id, title, type, batches, isFree, windowStart }): Promise<number>`. Queues an email to every active student of the test's batches. Free tests and tests with no batches send nothing.

Steps:
- [ ] Write failing integration tests:
  - the queue sends in order and respects the cap, the retry wait and the overlap lock
  - daily jobs run once a day, remind once per `validUntil`, and mark enrolments expired
  - publishing a test queues one email per active student
  - first verification queues a welcome email, a second sign-in doesn't
  - the tick route returns 503, 401 or 200
- [ ] Implement the models, queue, daily jobs, tick, route and scheduled function; move class-change emails onto the queue.
- [ ] Run `npx vitest run tests/integration tests/unit` and `npx tsc --noEmit`, then commit.

### Task 2: Nightly backups and restore script

**Files:**
- Create: `lib/backups/store.ts` (put, list and delete under `backups/`: R2 via aws4fetch, or the local storage folder in development; `null` in production without R2), `lib/backups/backup.ts`, `scripts/restore-backup.ts`
- Modify: `lib/jobs/tick.ts` (backup step), `.env.example`
- Test: `tests/integration/backups.test.ts`

**Interfaces:**
- `BACKUP_COLLECTIONS = ["users", "enrolments", "payments", "attempts", "questions", "tests"]`
- `backupStep(now: Date): Promise<{ collection: string } | { done: true } | { skipped: string }>`. Once the day's daily jobs are done, it exports the next collection not yet in `jobruns.backup:<day>.done` to `backups/<day>/<collection>.json.gz` (gzipped EJSON lines). After the last one it deletes day folders older than 30 days.
- `scripts/restore-backup.ts --day YYYY-MM-DD [--collection name] [--file path] --yes`. Reads from the store, or from a downloaded file; without `--yes` it only prints counts. It restores into a database named by `RESTORE_MONGODB_URI` (required), so it can never write over production by accident.

Steps:
- [ ] Failing test: running the backup step 6 times writes 6 files with the right document counts; a 7th call returns done; old days are pruned; the restore reads one file back into an empty database with equal documents.
- [ ] Implement, run the tests, commit.

### Task 3: Error reporting and security headers

**Files:**
- Create: `instrumentation.ts` (`onRequestError`), `instrumentation-client.ts` (window `error` and `unhandledrejection` → `navigator.sendBeacon("/api/client-errors")`), `lib/monitoring/report.ts` (`reportError(err, context)`: a structured `console.error` line with digest, route and message; plus a Sentry envelope POST when `SENTRY_DSN` is set, with a 2 s timeout, never throwing), `app/api/client-errors/route.ts` (30 per IP per hour, a 4 KB body limit, same-origin only)
- Modify: `next.config.ts` (`headers()`: X-Content-Type-Options, Referrer-Policy, X-Frame-Options DENY, Permissions-Policy, HSTS in production), `app/global-error.tsx` if needed
- Test: `tests/unit/monitoring.test.ts` (DSN parsing, envelope shape, no throw on a network failure); e2e check of the headers in `tests/e2e/smoke.spec.ts`

Steps:
- [ ] Failing tests, implement, run, commit.

### Task 4: Load-test kit, launch checklist, docs and verification

**Files:**
- Create: `scripts/load/make-sessions.ts` (creates N load-test students enrolled in a chosen batch and writes their signed session cookies to a file; refuses to run unless `LOAD_TEST=1`), `scripts/load/exam.js` (k6: 300 virtual students start the test, save an answer every 20–40 s, then submit), `docs/launch-checklist.md`
- Modify: `README.md` (Notifications and scheduler, Backups, Error reporting, Load test), `.env.example` (`EMAIL_DAILY_CAP`, `SENTRY_DSN`)
- Test: `tests/integration/load-sessions.test.ts` (a made cookie is accepted by `auth.api.getSession`)

Steps:
- [ ] Write and test, then run the full verification: lint, tsc, `npm test`, full Playwright, `npx next build`. Restart the dev server, then commit.
