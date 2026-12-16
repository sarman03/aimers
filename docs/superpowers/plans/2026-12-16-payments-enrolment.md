# Payments and Enrolment (Step 4) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A student can buy a course batch and get access at once, the admin can record offline payments, grant and manage enrolments and see students, and both sides can view and print receipts. Payment success is **mocked** until Razorpay keys are added at launch.

**Architecture:**
- **Gateway:** `lib/payments/gateway.ts` defines a small `PaymentGateway` interface with `createOrder` and `verifyPayment`. Today `getGateway()` returns `mockGateway`, which approves every payment.
- **Swapping in Razorpay** (step 10): add `razorpayGateway`, a checkout script and the webhook route. Nothing else changes, because every path ends in the same `activateEnrolment(paymentId)`.
- **Repeat-safe activation:** `activateEnrolment` can run more than once without harm. It uses atomic conditional updates (`status: created → paid`, an optimistic `payment` field on the enrolment, and a unique `(student, batch)` index) instead of a transaction, so it also works on the standalone in-memory Mongo used in tests.

**Tech Stack:** Next.js 16.5 (server actions, `instant = false` pages), Mongoose, Zod 4, Vitest + mongodb-memory-server, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-16-aimers-platform-design.md` §5 (enrolments, payments), §6.3–6.6, §6.14, §11 step 4.

## Global Constraints

- **Pricing:**
  - Prices are stored in whole rupees on `Course`; payments are stored in **paise** (`amount = price * 100`).
  - The server always works out the price itself and never trusts a price sent by the browser.
- **Access rule:** `hasActiveEnrolment(student, batch)` is true only when `status === "active"` and `now < validUntil`.
- **Uniqueness:** one enrolment per `(student, batch)`, enforced by a unique index.
- **Guardian consent:** minors without guardian consent cannot check out. Checkout returns this message: "Your parent or guardian needs to confirm your account before you can buy a course."
- **Receipt numbers:** `AIM-<IST year>-<5-digit sequence>`, taken from a `counters` collection.
- **Test mode is visible:** every checkout screen states "Test mode: payments are simulated and no money is charged." until a real gateway is configured.
- **Receipts:** a printable HTML page; the browser's "Save as PDF" produces the file. No PDF library is added.
- **Accessibility:** contrast ≥ 4.5:1 (gold-700 for gold text on white), touch targets ≥ 44px, labels plus `aria-invalid`/`aria-describedby`, and the existing admin action pattern (`adminActor` → `safeParse` → service → `refresh`/`redirect`).
- **Audit:** every admin change is audited through `writeAudit`.
- **Commits** end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

---

### Task 1: Models, gateway and repeat-safe activation

**Files:**
- Create: `lib/db/models/{payment,enrolment,counter}.ts`; modify `lib/db/models/index.ts`
- Create: `lib/payments/gateway.ts`, `lib/payments/receipt-number.ts`, `lib/payments/enrolment.ts`, `lib/payments/checkout.ts`
- Modify: `lib/email/templates.ts` (`paymentConfirmationEmail`)
- Test: `tests/integration/payments.test.ts`

**Interfaces (produced):**
- `Payment` model:
  - `student`, `course`, `batch` (ObjectId)
  - `amount` (paise), `method` (`online | bank_transfer | upi_offline | cash | other | free`), `status` (`created | paid | failed | refunded`)
  - `gateway` (`mock | razorpay | none`), `gatewayOrderId` (unique sparse), `gatewayPaymentId` (unique sparse)
  - `reference`, `note`, `paidAt`, `receiptNo` (unique sparse), `recordedBy`; timestamps
- `Enrolment` model:
  - `student`, `course`, `batch`, `status` (`active | suspended | expired | refunded`)
  - `validFrom`, `validUntil`, `source` (`online | offline | admin_grant | free`), `payment` (ObjectId | null); timestamps
  - Unique index on `{student, batch}`
- `Counter` model: `{ _id: string, seq: number }`
- `getGateway(): PaymentGateway`, with `isTestMode(): boolean`
- `activateEnrolment(paymentId: string): Promise<{ enrolmentId: string; receiptNo: string; firstActivation: boolean }>`
- `hasActiveEnrolment(studentId: string, batchId: string): Promise<boolean>`
- `startCheckout(user: SessionUser, input: { courseId: string; batchId: string }): Promise<{ paymentId: string; orderId: string; amount: number }>`, which throws `CheckoutError(message)`
- `completeCheckout(user: SessionUser, input: { paymentId: string; orderId: string; gatewayPaymentId: string; signature: string }): Promise<{ enrolmentId: string }>`

**Activation algorithm:**
1. `Payment.findOneAndUpdate({_id, status: {$in: ["created","failed"]}}, {$set: {status: "paid", paidAt: payment.paidAt ?? now}})`.
   - If no document matches, re-read the payment. A missing payment throws, and so does a refunded one.
   - If the payment is already paid, continue to step 3 with `firstActivation = false`.
2. Only the winner of step 1 takes the next receipt number (`$inc` on counter `receipt-<year>`) and sets `receiptNo`.
3. Read the enrolment for `(student, batch)`.
   - If its `payment` equals this payment, return it.
   - If no enrolment exists, `create` it with `validFrom = now` and `validUntil = now + validityDays`. On duplicate-key error 11000, retry the read.
   - Otherwise set `base = max(now, validUntil)` if the existing enrolment is active, else `base = now`. Update it with the filter `{_id, payment: existing.payment}`, setting `status` to active, `validFrom: now`, `validUntil: base + days`, `payment`, `source` and `course`. If no document matches, retry the read.
4. When `firstActivation` is true, send the confirmation email. Email failures are logged and never thrown.

**`startCheckout` checks** (each failure throws a `CheckoutError` with the message shown):
- The user's role is student.
- Guardian consent is given (the message from Global Constraints).
- The course is published. Otherwise: "This course is not available."
- The batch belongs to the course and is open for enrolment. Otherwise: "This batch is not open for enrolment."
- The batch is not at capacity, counting active enrolments. Otherwise: "This batch is full."
- There is no active, in-date enrolment. Otherwise: "You are already enrolled in this batch."

When all checks pass, it creates the payment record.

**Free courses:** method `free`, gateway `none`, amount 0. The payment is activated straight away. The return value carries `orderId: ""`, and the caller skips `completeCheckout`.

- [ ] **Steps:**
  - Write `tests/integration/payments.test.ts` covering:
    - A checkout by a minor without consent is refused.
    - A closed batch is refused.
    - A full batch is refused.
    - A paid checkout activates the enrolment with the right `validUntil` and a receipt number.
    - Calling `activateEnrolment` twice at once (`Promise.all`) gives one enrolment and one receipt number.
    - A second checkout while enrolled is refused.
    - Renewing an expired enrolment starts from now; renewing an active one extends from `validUntil`.
    - `hasActiveEnrolment` is false once the enrolment expires or is suspended.
    - A free course enrols with amount 0.
  - Run the tests and confirm they fail.
  - Implement the models and services.
  - Run the tests and confirm they pass.
  - Commit: `feat(payments): payment and enrolment models with repeat-safe activation (mock gateway)`.

### Task 2: Checkout page and course page "Buy Now"

**Files:**
- Create: `app/student/checkout/[slug]/{page.tsx,actions.ts}` and `components/features/payments/checkout-form.tsx`
- Modify: `app/(public)/courses/[slug]/page.tsx`. Point `buyHref` at `/student/checkout/<slug>`, and set the footnote to "Online payment, or bank transfer: contact us."

**Behaviour:**
- `requireRole(["student"], path)`; signed-out users go to login and come back to checkout.
- The page shows:
  - the course title, price/MRP and validity
  - a radio group of open batches with start dates; the first is preselected, and full batches are disabled with "Full"
  - the test-mode notice
  - a "Pay ₹X" button, or "Enrol for free" for free courses
- If the course has no open batches, the page shows the "No batches are open right now" state and a contact link.
- A minor without consent sees the consent notice instead of the form.
- If the student already has an active enrolment for an open batch, the page shows "You're already enrolled" with a link to the course.
- `payNowAction` does the following, in order:
  1. Validates `{courseId, batchId}`.
  2. Calls `startCheckout`.
  3. For a non-free course, gets the mock payment result from `getGateway().simulatePayment(order)` and calls `completeCheckout`.
  4. Redirects to `/student/courses/<enrolmentId>?done=paid`.
- A `CheckoutError` is returned as `{error}`, which a form alert shows.

- [ ] **Steps:**
  - Implement the page and action.
  - Run lint and typecheck.
  - In the browser, open the course page, follow Buy Now through login to checkout, pay, and land on the course.
  - Commit: `feat(payments): checkout page with simulated payment`.

### Task 3: Student "My courses", course view, payment history and receipt

**Files:**
- Create: `lib/payments/student.ts`, exporting `listMyEnrolments(studentId)`, `getMyEnrolment(studentId, enrolmentId)`, `listMyPayments(studentId)` and `getReceipt(paymentId, viewer)`
- Create:
  - `app/student/courses/page.tsx`
  - `app/student/courses/[id]/page.tsx`
  - `app/student/payments/page.tsx`
  - `app/student/payments/[id]/receipt/page.tsx`
  - `components/features/payments/receipt.tsx` (shared with admin)
  - `components/features/payments/print-button.tsx`
  - `components/dashboard/student-nav.tsx`
- Modify: `app/student/layout.tsx` (nav: Home, My courses, Payments), `app/student/page.tsx` (real course count, expiry warnings for courses ending within 15 days, links)
- Test: `tests/integration/payments-student.test.ts`

**Behaviour:**
- **Enrolment states:** an enrolment is shown as "Active", "Expires in N days" (≤ 15), "Expired", "Suspended" or "Refunded".
- **Receipt access:** students can open only their own receipts, and only for paid or refunded payments; anything else returns `notFound()`.
- **Receipt contents:**
  - receipt number, date and student name and email
  - course and batch, amount (formatINR of paise/100), method label and reference
  - the "Aimers by Armaan Sood" header
  - the note "This is a payment receipt, not a tax invoice."
  - in print CSS, only the receipt prints
- **Flash:** `?done=paid` on the course view shows "Payment successful. Your course is active."

- [ ] **Steps:**
  - Write tests checking that each list contains only the student's own records and that receipt access is denied to other students.
  - Implement.
  - Run lint, typecheck and the tests.
  - Check in the browser.
  - Commit: `feat(student): my courses, payment history and printable receipts`.

### Task 4: Admin payments: list, offline payment, CSV, overview

**Files:**
- Create: `lib/admin/payments/payments.ts`, exporting `listPaymentsAdmin({status, q, page})`, `offlinePaymentSchema`, `recordOfflinePayment(input, actor)` and `paymentStats()`
- Create:
  - `app/admin/payments/{page.tsx,actions.ts,new/page.tsx,[id]/receipt/page.tsx}`
  - `app/admin/payments/export/route.ts`
  - `components/admin/payments/offline-payment-form.tsx`
- Modify: `components/admin/admin-nav.tsx` (Students, Payments), `app/admin/page.tsx` (revenue today/month, active enrolments, recent payments)
- Test: `tests/integration/admin-payments.test.ts`

**Offline payment fields:**
- student email, plus a student name used only when the email is new (a new account is then created as a verified student)
- batch (select grouped by course; the course comes from the batch)
- amount in rupees (1–10,00,000)
- method (bank_transfer, upi_offline, cash, other) and paid-on date
- reference (optional, max 100) and note (optional, max 500)

**How it is recorded:** creates the payment as created, then calls `activateEnrolment`. Audit entry `payment.offline_recorded`.

**Rules:**
- An email that belongs to a teacher or admin gives the field error "This email belongs to a staff account".
- Recording a payment for an already active enrolment extends it, and the success message says so.

**CSV export:**
- Admin-only; others get 403.
- Columns: receipt no, date, student, email, course, batch, amount (₹), method, status, reference.
- Cells starting with `= + - @` are escaped by prefixing `'`.

- [ ] **Steps:**
  - Write tests for:
    - recording an offline payment for a new email (creates the student and enrolment)
    - a staff email being refused
    - list filters
    - stats
    - CSV escaping, through the exported `toCsv` function
  - Implement.
  - Run the checks.
  - Check in the browser.
  - Commit: `feat(admin): payments list, offline payments, CSV export and revenue overview`.

### Task 5: Admin students and enrolment management

**Files:**
- Create: `lib/admin/students/students.ts`, exporting:
  - `listStudentsAdmin({q, page})`
  - `getStudentAdmin(id)`
  - `setStudentStatus(id, status, actor)`
  - `grantEnrolmentSchema`, `grantEnrolment(input, actor)`
  - `enrolmentUpdateSchema`, `updateEnrolment(id, input, actor)`, for the actions extend (validUntil date), suspend, reactivate, move (batch in the same course) and refund
- Create:
  - `app/admin/students/{page.tsx,actions.ts,[id]/page.tsx}`
  - `components/admin/students/{enrolment-card.tsx,grant-form.tsx,student-status-form.tsx}`
- Test: `tests/integration/admin-students.test.ts`

**Behaviour:**
- **Students list:** searchable by name, email or mobile; 25 per page; shows name, email, mobile, city, the number of active courses and the status.
- **Profile:** details, guardian info with a "Record guardian consent" button (calls the existing `recordGuardianConsentByAdmin`), suspend/reactivate, enrolment cards, payments with receipt links, and a grant form.
- **Refund:** marks the enrolment refunded and its payment refunded, and revokes access.
- **Move:** fails with the field error "This student is already in that batch" when an enrolment for that batch already exists.
- **Suspending a student** also deletes their sessions, so they are signed out.
- **Audit:** every action is audited.

- [ ] **Steps:**
  - Write tests for grant, extend, suspend/reactivate, move (including the conflict), refund (enrolment and payment) and student suspension (sessions removed).
  - Implement.
  - Run the checks.
  - Check in the browser.
  - Commit: `feat(admin): students and enrolment management`.

### Task 6: End-to-end tests, docs, final verification

**Files:**
- Create: `tests/e2e/payments.spec.ts` (desktop)
- Modify: `scripts/e2e-server.ts` (seed `buyer@example.com` as a student and `payments-admin@example.com` as an admin), `README.md` (Payments section: test mode, how Razorpay plugs in later, receipts), `.env.example` (commented `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, marked "added at launch")

**E2E scenarios:**
1. The buyer logs in, opens a course, clicks Buy Now, pays, sees the course in My courses and sees the receipt.
2. The admin records an offline payment for a new email, sees it in Payments, and sees the student in Students with an active enrolment.

- [ ] **Steps:**
  - Write the specs.
  - Run the full checks: `npm run lint`, `npm run typecheck`, `npm test`, `npx playwright test`, and the production build.
  - Commit: `test(payments): end-to-end purchase and offline payment; document test mode`.
