# Aimers by Armaan Sood — Platform Design (Phase 1)

**Date:** 2026-12-16
**Status:** Draft, awaiting review
**Source requirements:** "Aimers by Armaan Sood — Complete Website Development Requirements Document"

---

## 1. Summary

Aimers is an online coaching platform for students preparing for PAU CET, PPMET, other university entrance exams and agriculture competitive exams. A student can find a course, register, pay, join live classes, download study material, take online tests and track their results, all on one website. The founder (Super Admin) runs everything from an admin dashboard. Teachers manage their own subjects and batches.

Phase 1 is built as **one Next.js application** backed by **MongoDB Atlas** and deployed on **Netlify's free plan**. The aim is close to zero fixed monthly cost at launch.

### 1.1 What is in Phase 1

- Public website: home, about, course category pages, course details, faculty, results, free resources, FAQ, contact, legal pages
- Registration and login with an **email OTP** (no passwords)
- Admin-created student accounts
- Exam categories, courses, batches, subjects, chapters and topics
- **Razorpay** online payments with automatic enrolment
- Recording offline payments, receipts, and course validity periods
- Student dashboard
- Teacher dashboard
- Super Admin dashboard, including content management for the website
- **Live classes**: the admin posts a Google Meet link and class details, and only enrolled students see it
- Study materials (PDFs) with access control
- Question bank with bulk CSV/Excel import and export
- **Online exam engine**: scheduled live tests and practice tests, timer controlled by the server, answers saved automatically, automatic submission, instant results
- Results and basic performance reports for students, teachers and admins
- Transactional emails sent through Gmail SMTP, plus in-app announcements
- WhatsApp click-to-chat buttons
- Audit log of admin actions

### 1.2 What is deliberately left for later

| Feature | When | Why |
|---|---|---|
| Recorded lecture library and video hosting | Phase 2 | The client decided this on 2026-12-16 to avoid video hosting costs at launch. The data model leaves room for it (§6.11). |
| SMS OTP login | Later | Costs money and needs DLT registration. Email OTP is free. |
| Automated WhatsApp messages (Business API) | Phase 2 | Each message costs money. Click-to-chat buttons cover Phase 1. |
| Leaderboards, advanced analytics | Phase 2 | As listed in the requirements document. |
| Coupons, referrals, blog | Phase 2 | As listed in the requirements document. |
| Teachers creating live classes | Later (switchable) | The client decided only the admin posts classes in Phase 1. The permission exists but is turned off. |
| Native mobile apps | Future | The `/api` routes are designed so that apps can use them later. |

> **Note for the client:** the requirements document says recorded lectures must be in Phase 1. Moving them to Phase 2 was a deliberate decision. Please confirm the founder agrees.

---

## 2. Decisions and costs

| Area | Choice | Monthly cost at launch |
|---|---|---|
| Application | Next.js (App Router) + TypeScript, a single app | — |
| Hosting | Netlify free plan (commercial use allowed, 300 credits/month) | $0. Upgrade to Personal ($9) if credits run low. |
| Database | MongoDB Atlas through a `MONGODB_URI` connection string, using Mongoose | $0 on M0. Move to a paid tier before real payment data builds up (§9.4). |
| Authentication | Better Auth with the email-OTP plugin and the MongoDB adapter | $0 |
| Email | Gmail SMTP through Nodemailer with an App Password | $0 (about 500 recipients/day) |
| File storage | Cloudflare R2 (S3-compatible): one private bucket and one public bucket | $0 up to 10 GB |
| Live classes | Google Meet on a free Aimers Gmail host account; classes are 1 hour or less | $0 (60-minute cap, 100 participants) |
| Payments | Razorpay Standard Checkout + webhooks | About 2% + GST per transaction |
| WhatsApp | `wa.me` click-to-chat links | $0 |
| Error monitoring | Sentry free tier | $0 |
| UI | Tailwind CSS + shadcn/ui components, themed navy/gold | — |

**The code is not tied to any one host.** Nothing in the application code depends on Netlify or Vercel features. Host-specific behaviour is limited to configuration files (`netlify.toml`) and one scheduled-function entry point, so moving to Vercel later only means changing configuration.

---

## 3. Architecture

### 3.1 Overview

```
Browser (student / teacher / admin)
        │
        ▼
Next.js app on Netlify
 ├─ Public pages (mostly static or ISR to save credits)
 ├─ Role-gated pages: /student  /teacher  /admin
 ├─ Route handlers: /api/*  (JSON, Zod-validated)
 └─ Scheduled function: exam auto-submit sweep, nightly backup export
        │                     │                     │
        ▼                     ▼                     ▼
 MongoDB Atlas          Cloudflare R2          External services
 (Mongoose)             (signed URLs)          Razorpay · Gmail SMTP · Google Meet links
```

### 3.2 Folder layout

```
/
├── app/
│   ├── (public)/            home, about, exams/[category], courses/[slug], faculty, results,
│   │                        free-resources, test-series, study-material, contact, faq, legal pages
│   ├── (auth)/              login, register, verify
│   ├── student/             dashboard and student features
│   ├── teacher/             teacher dashboard
│   ├── admin/               admin dashboard
│   └── api/                 route handlers (also the future mobile API)
├── components/
│   ├── ui/                  shadcn primitives, themed
│   ├── brand/               Logo (placeholder slot), header, footer, WhatsApp button
│   └── features/            exam/, payments/, classes/, materials/ ...
├── lib/
│   ├── db/                  connection cache + Mongoose models
│   ├── auth/                Better Auth config, session helpers, role guards
│   ├── permissions/         canAccessBatch(), canManageSubject() ...
│   ├── payments/            Razorpay client, signature verification, activateEnrolment()
│   ├── exam/                attempt lifecycle, evaluation, test generation
│   ├── storage/             R2 presigned URL helpers
│   ├── email/               Nodemailer transport + templates
│   └── audit/               audit log writer
├── netlify/functions/       scheduled function entry points (thin wrappers around lib/)
├── tests/                   unit, integration, e2e
└── docs/
```

Each module in `lib/` has a small public interface, and the route handlers stay thin. For example, `lib/payments` exposes `createOrder()`, `verifyCheckout()`, `handleWebhook()` and `activateEnrolment()`. Routes and the webhook both call the same `activateEnrolment()`.

### 3.3 What serverless hosting changes

- **Reusing the database connection:** the Mongoose connection is cached on `globalThis` so that warm function instances share it. The connection pool is kept small (`maxPoolSize: 10`).
- **Atlas network access:** Netlify's outgoing IP addresses are not fixed, so the Atlas allowlist is `0.0.0.0/0`. Protection comes from a strong, least-privilege database user whose credentials are stored only in Netlify environment variables.
- **Atlas region:** Netlify does not document a Mumbai function region. Create the Atlas cluster in the AWS region closest to wherever Netlify's functions actually run for this site. Check this after the first deploy.
- **No always-running worker:** jobs that depend on time (exam auto-submit) are designed to work without one (§6.8.5). A scheduled function sweeps up anything left over.
- **Request size limits:** files never pass through a function. The browser uploads directly to R2 using a presigned PUT URL.
- **Saving Netlify credits:** public pages are statically generated with incremental regeneration and refreshed when the admin edits content. Only dashboards and the API run on demand.

---

## 4. Roles and permissions

| Role | Who | Scope |
|---|---|---|
| `student` | Registered learners | Only their own data. Paid resources only for batches where their enrolment is active and in date. |
| `teacher` | Faculty with a login | Only the batch + subject pairs assigned to them (`TeacherAssignment`) |
| `admin` | Founder (Super Admin) | Everything |

Rules:

- Every protected page and every API route checks the role and scope **on the server**. Hiding things in the interface is never relied on for security.
- `hasActiveEnrolment(studentId, batchId)` is true only when the enrolment has `status: active` and `now < validUntil`.
- Teacher checks use `canManage(teacherId, batchId, subjectId)`.
- A suspended user's sessions are revoked, and every request checks the user's `status`.
- Feature flags in `Settings` let the admin give teachers more powers later (e.g. `teachersCanScheduleClasses`).

---

## 5. Data model (MongoDB collections)

Key fields only. Every collection has `createdAt` and `updatedAt`. Any field marked "ref" stores an `ObjectId`.

### 5.1 People and authentication
- **users**
  - Fields: `name`, `email` (unique, lowercase), `mobile`, `role`, `status` (`active | suspended`), `emailVerified`
  - Student profile: `city`, `state`, `qualification`, `targetExam` (ref examCategory), `targetYear`, `coursePreference`, `dateOfBirth`
  - Guardian details: `guardian: { name, email, consentAt }`
  - Teacher profile: ref `faculty`
- **sessions, verifications**: managed by Better Auth. OTPs are stored hashed and expire.
- **teacherAssignments**: `teacher`, `batch`, `subjects[]`. Unique on (teacher, batch).

### 5.2 Academic structure
- **examCategories**: `name`, `slug`, `description`, `banner`, `order`. The four seeded categories are PAU CET, PPMET, Other University Entrance Exams and Agriculture Competitive Exams.
- **subjects**: `name`, `examCategories[]`
- **chapters**: `subject`, `name`, `order`
- **topics**: `chapter`, `name`, `order`
- **courses**
  - Basics: `title`, `slug`, `examCategory`, `description`, `highlights[]`, `syllabus` (rich text), `subjects[]`, `faculty[]`, `thumbnail`
  - Pricing and validity: `price`, `mrp`, `validityDays` (default 365), `durationText`
  - Flags: `isPublished`, `isFree`
- **batches**: `course`, `name`, `startDate`, `endDate`, `isOpenForEnrolment`, `capacity?`

A student buys a **course** and chooses one of its open **batches** at checkout. The price is set on the course.

### 5.3 Commerce
- **enrolments**
  - Fields: `student`, `course`, `batch`, `status` (`active | suspended | expired | refunded`), `validFrom`, `validUntil`, `source` (`razorpay | offline | admin_grant`), `payment` (ref)
  - **Unique index on (student, batch).** Expired enrolments are found by querying `validUntil`, so no cron job is needed.
- **payments**
  - Fields: `student`, `course`, `batch`, `amount` (paise), `method` (`razorpay | bank_transfer | upi_offline | cash | other`), `status` (`created | paid | failed | refunded`)
  - Razorpay IDs: `razorpayOrderId` (unique, sparse), `razorpayPaymentId` (unique, sparse)
  - Offline details: `offlineReference`, `paidAt`, `recordedBy`, `verifiedBy`
  - Receipt: `receiptNo` (unique, sequential)
- **counters**: atomic sequence for `receiptNo`

### 5.4 Teaching
- **liveClasses**
  - Fields: `title`, `batches[]`, `subject`, `chapter?`, `topic?`, `teacher` (ref faculty), `startAt`, `durationMin` (≤ 60 by default)
  - Meeting: `platform` (`google_meet | youtube_live | zoom | other`), `meetingUrl`
  - Status and notes: `status` (`scheduled | rescheduled | cancelled | completed`), `notes`, `createdBy`
- **materials**
  - Fields: `title`, `type` (`notes | practice_paper | pyq | important_questions | revision | other`)
  - Placement: `course?`, `batches[]`, `subject`, `chapter?`, `topic?`
  - File: `fileKey` (R2 private), `fileSize`
  - Flags and author: `isFree`, `uploadedBy`, `isPublished`
- **announcements**
  - Fields: `title`, `body`, `audience` (`public | all_students | batches`), `batches[]`, `pinned`, `publishAt`

### 5.5 Assessment
- **questions**
  - Content: `text` (rich text with optional images), `options[]` of `{ id, text, image? }`, `correctOptionId`, `explanation`
  - Classification: `examCategory`, `subject`, `chapter`, `topic`, `difficulty` (`easy | medium | hard`)
  - Marking defaults: `defaultMarks`, `defaultNegative`
  - History and ownership: `version`, `createdBy`, `isArchived`
- **questionHistory**: a snapshot of the previous content whenever a question is edited (`question`, `version`, `snapshot`, `editedBy`)
- **tests**
  - Description: `title`, `type` (`live | practice | chapter | topic | subject | mock | pyq | special`), `batches[]`, `isFree`, `instructions`
  - Sections: `sections[]` of `{ name, questions[]: { questionId, version, snapshot }, marksPerQuestion, negativeMarks }`
  - Timing and attempts: `durationMin`, `windowStart?`, `windowEnd?`, `maxAttempts`
  - Result rules: `passingPercent?`, `shuffleQuestions`, `shuffleOptions`, `resultPolicy: { showScore: 'immediate', showAnswers: 'immediate' | 'after_window' | 'manual', answersReleasedAt? }`
  - Status: `status` (`draft | published | closed`), `createdBy`
- **attempts**
  - Fields: `test`, `student`, `attemptNo`, `startedAt`, `deadline`, `status` (`in_progress | submitted | auto_submitted`)
  - Answers: `answers[]` of `{ questionKey, selectedOptionId | null, markedForReview, savedAt }`
  - Ordering: `questionOrder[]` (the shuffle stored for this attempt)
  - Outcome: `submittedAt`, `result: { score, maxScore, percent, correct, incorrect, unanswered, timeTakenSec, sectionScores[], subjectBreakdown[], chapterBreakdown[] }`
  - Indexes: **unique on (test, student, attemptNo)**; index on (status, deadline) for the sweep

### 5.6 Site content and operations
- **faculty**: `name`, `slug`, `photo`, `qualifications`, `university`, `background`, `specialisation`, `subjectsAtAimers[]`, `bio`, `experience`, `order`, `isPublished`, `user?` (ref, if they have a login)
- **siteContent**: one document per editable section (`hero`, `about`, `vision`, `mission`, `whyChoose`, `contact`, `social`, `whatsapp`) with typed JSON `data`
- **testimonials**: `studentName`, `photo?`, `exam`, `year`, `rank/score?`, `quote`, `consentRecorded: boolean`, `isPublished`
- **freeResources**: `type` (`demo_lecture | sample_test | notes | article`), `title`, `url | test | material`, `isPublished`
- **faqs**: `question`, `answer`, `category`, `order`
- **enquiries**: `name`, `mobile`, `email?`, `purpose` (`admission | course | support | general`), `message`, `status`
- **feedback**: `student`, `course?`, `liveClass?`, `rating`, `comment`
- **auditLogs**: `actor`, `action`, `entity`, `entityId`, `before?`, `after?`, `at`. Written for every admin or teacher change.
- **settings**: a single document holding feature flags, email sender, WhatsApp number and default validity

---

## 6. Features

### 6.1 Public website

Pages:
- `/`, `/about`
- `/exams/[category]`: courses and batches in that category
- `/courses/[slug]`
- `/test-series`, `/study-material` (free + paid catalogue)
- `/faculty`, `/faculty/[slug]`
- `/results`, `/free-resources`, `/faq`, `/contact`
- `/privacy`, `/terms`, `/refund-policy`

Homepage sections, in order:
1. Navigation bar with the logo slot
2. Hero with "Explore Courses" and "Register Now" buttons
3. Exam category cards (4)
4. Featured courses
5. Why Choose Aimers
6. About summary, vision and mission
7. Faculty preview
8. Results and testimonials
9. Free resources
10. Admission enquiry form + contact details
11. Footer with social links

A floating **WhatsApp button** appears on every public page. It opens a small menu of four choices (New admission, Course enquiry, Existing student support, General). Each opens `wa.me/<number>?text=<prefilled purpose>`.

All homepage text and images come from `siteContent` and the related collections, so the admin edits them without touching code.

SEO: metadata for each page, Open Graph images, `sitemap.xml`, `robots.txt`, and structured data (`Course`, `EducationalOrganization`).

### 6.2 Registration and login (email OTP)

1. **Self-registration**
   - The form collects: name, email, mobile, city, state, qualification, target exam, target year, course preference and date of birth, plus agreement to the terms and privacy policy.
   - The student is sent an OTP, verifies it, and the account is created.
2. **Login:** the student enters their email, receives a 6-digit OTP and verifies it. They get a session cookie (httpOnly, Secure, SameSite=Lax) and are redirected to their role's dashboard.
3. **Admin-created accounts:** the admin enters the student's details and email. The account starts verified. An optional welcome email tells the student to log in with an OTP. No activation link or password is needed.
4. **OTP rules**
   - 6 digits, valid for 10 minutes, stored hashed
   - At most 5 wrong tries
   - 60 seconds between resends
   - At most 10 OTP emails per address per hour
   - Requests are rate-limited by IP address
5. **Under-18 students (DPDP Act 2023 / DPDP Rules 2025)**
   - If the date of birth shows the student is under 18, guardian name and guardian email are required.
   - The guardian is sent a confirmation link and the time of consent is recorded.
   - Until the guardian confirms, the student can browse and use free content but **cannot buy a course**. The admin can record consent manually.
   - *Needs a legal check before launch.*

### 6.3 Course catalogue and checkout

The course page shows the description, highlights, syllabus, subjects, faculty, price/MRP, validity, open batches and a "Buy Now" button.

Checkout flow:
1. The student must be logged in, choose a batch, and have guardian consent if they are a minor.
2. `POST /api/payments/orders { courseId, batchId }`
   - The server works out the price itself; it never trusts a price sent by the browser.
   - It rejects the request if an active enrolment already exists, then creates a Razorpay order and a `payments` record with status `created`.
3. Razorpay Checkout opens in the browser.
4. On success, the browser sends `POST /api/payments/verify { order_id, payment_id, signature }`.
   - The server checks `HMAC_SHA256(order_id|payment_id, key_secret)` and then calls `activateEnrolment()`.
5. **Webhook** `POST /api/payments/webhook` handles `payment.captured` and `order.paid`.
   - It verifies the `X-Razorpay-Signature` header against the **raw** request body using the webhook secret, then calls the same `activateEnrolment()`.
   - This activates the course even if the student closed the browser before step 4.
6. `activateEnrolment(paymentId)` runs in a **MongoDB transaction** and can safely be called more than once:
   - mark the payment `paid` (only if it isn't already)
   - upsert the enrolment (`validFrom = now`, `validUntil = now + course.validityDays`)
   - assign `receiptNo`
   - send the confirmation email *after* the transaction commits
   - If both the verify call and the webhook arrive, the unique indexes and status checks make the second one do nothing.
7. The student is sent to `/student/courses/[id]` with a success message.

Failed or abandoned payments stay as `created` or `failed` records and are shown to the admin.

### 6.4 Offline payments and admin enrolment

From **Admin → Payments → Record offline payment**, the admin can:
- find or create the student
- choose the course and batch
- enter the amount, method, date and reference number
- mark the payment verified

This creates `payments` (`paid`) and calls the same `activateEnrolment()`. A receipt is generated.

From **Admin → Enrolments**, the admin can:
- extend or change `validUntil`
- suspend or reactivate an enrolment
- move a student to another batch
- mark an enrolment refunded

Refunds themselves are carried out in the Razorpay dashboard in Phase 1. The app records them and revokes access.

### 6.5 Receipts

- A PDF receipt is generated when requested (`/api/payments/[id]/receipt`).
- It includes the receipt number, date, student, course/batch, amount, method and reference.
- Students download receipts from Payment History.
- *Open item:* if Aimers is GST-registered, the receipt format must become a GST tax invoice with GSTIN, HSN/SAC code and a tax breakdown.

### 6.6 Student dashboard (`/student`)

On mobile, a bottom tab bar gives quick access to Home, My Courses, Classes, Tests and Profile. The pages are:

- **Home:** welcome message, the next live class with a Join button, upcoming tests, the latest announcements, and expiry warnings for courses ending within 15 days
- **My Courses / Batches:** active and expired enrolments with their validity dates
- **Live Classes and Timetable:** upcoming and past classes for the student's active batches, shown as a list and a weekly view
- **Tests:** available, upcoming, attempted and closed tests
- **Results:** a list of results and each attempt's report
- **Study Materials:** filter by course, subject and chapter, then download
- **Performance:** tests attempted, average, highest, subject- and chapter-wise accuracy, and a chart of scores over time
- **Announcements**
- **Payment History** with receipts
- **Profile**
- **Support:** WhatsApp support link, enquiry form and feedback form

### 6.7 Live classes (Phase 1: admin posts Meet links)

**Admin → Live Classes → New:**
- Fields: title, batches, subject, chapter/topic, teacher, date/time, duration (default 60), platform, meeting link and notes
- Actions: edit, reschedule (sets the status and keeps the old time for the record), cancel

**What students see:** classes for their active batches only, showing teacher, subject, topic and time.
- The **Join** button calls `GET /api/classes/[id]/join`. The server checks the student's enrolment and only then returns the link.
- The link is never included in the page HTML and never shown to students who aren't enrolled.
- The button is active from 15 minutes before the start until the end time.

Rescheduling or cancelling a class creates an announcement for the affected batches and sends an email (§6.12).

**Advice for the host account (operational, not built in code):**
- Use one Aimers Gmail account as host and keep "Quick access" turned off so outsiders have to be admitted.
- Keep classes to 55 minutes because of the free plan's 60-minute cap.

### 6.8 Online exam engine (highest priority)

#### 6.8.1 Test types and settings
All test types (live, practice, chapter, topic, subject, mock, PYQ, special) share one model and differ only in their settings:
- **Live tests** have a common window (`windowStart`/`windowEnd`) and are allocated to batches.
- **Practice tests** have no window, or a long one, and a configurable `maxAttempts`.
- **Marking** is set per section (marks per question, negative marks). Total marks, percentage and pass criteria are calculated from these.
- **Result policy:** the score is always shown immediately. Correct answers and explanations are shown `immediate`, `after_window`, or when the teacher or admin releases them manually.

#### 6.8.2 Building a test
- **Manual:** pick questions from the bank using filters (subject, chapter, topic, difficulty, text search).
- **Random:** set a distribution, for example "Biology › Genetics: 10 medium, 5 hard", and the server picks questions at random. The admin can review and swap them before publishing.
- **On publish:** each question's current content and version is **copied into the test**. Editing the bank later never changes a published test or its past results.
- A published test can't have its questions changed once someone has attempted it. It can be closed and duplicated instead.

#### 6.8.3 Attempt lifecycle (server controls everything)
1. **Start:** `POST /api/tests/[id]/attempts`
   - The server checks eligibility: active enrolment (or a free test and logged in), the test window, and attempts remaining.
   - **If an attempt is already in progress, it is returned (resume)** instead of creating a new one.
   - Otherwise it creates the attempt with `deadline = min(now + duration, windowEnd)` and stores the shuffle order.
   - The response contains the questions and options in the shuffled order, **with no correct answers or explanations**, plus `deadline` and `serverNow`.
2. **Save an answer:** `PUT /api/attempts/[id]/answers/[questionKey] { selectedOptionId | null, markedForReview }`
   - A conditional update applies only if `status: in_progress` and `now ≤ deadline + 15 s grace`.
   - Saving the same answer twice has no extra effect.
   - The browser saves as soon as an option is clicked, waiting 300 ms in case of rapid changes. Unsent saves are queued in `localStorage` and retried when the connection returns.
3. **Timer:** the browser counts down to `deadline`, corrected by the difference between server time and the device clock. Changing the device clock or reloading the page has no effect. When the countdown reaches zero, the browser submits.
4. **Submit:** `POST /api/attempts/[id]/submit`
   - A single atomic `findOneAndUpdate({ _id, status: 'in_progress' } → status: 'submitted')`, then the attempt is evaluated and the result stored.
   - **A second submit returns the result already stored.** It never evaluates twice.
5. **Disconnection:** on reconnect, the browser fetches the attempt state (answers already saved + deadline) and carries on. Anything left in the local queue is sent if the deadline hasn't passed.

#### 6.8.4 Evaluation
For each question, the result is correct, incorrect or unanswered, giving `+marks`, `−negative` or `0`. The totals are:
- score, maximum score, percentage, correct/incorrect/unanswered counts, and time taken
- section scores, plus subject- and chapter-wise breakdowns (taken from each question's classification)

Evaluation is a **pure function** (`evaluate(testSnapshot, answers) → result`) and has thorough unit tests.

#### 6.8.5 Auto-submit without a background worker
- **When the attempt is next read:** any API call that touches an `in_progress` attempt past its deadline finalises it first, with status `auto_submitted` and only the answers saved by the deadline.
- **Sweep:** a scheduled function runs every few minutes and finalises any `in_progress` attempts whose `deadline` was more than 1 minute ago, in batches of 200.
- Either way, the answers counted are exactly those saved by the deadline (plus the grace period).

#### 6.8.6 Results page
- Score summary
- Breakdown by section, subject and chapter
- A question-by-question list showing the student's answer and status
- The correct answer and explanation, only when the result policy allows

#### 6.8.7 Exam screen
- Fixed header with the test name and countdown (warnings at 5 minutes and 1 minute)
- Question area
- **Question palette** coloured by state: not visited, not answered, answered, marked for review, answered + marked
- Previous / Save & Next / Mark for Review / Clear buttons
- A submit dialog summarising answered, unanswered and marked questions
- Works on a phone: on small screens the palette opens as a slide-up drawer

#### 6.8.8 Load
Target: 300 students in a live test at the same time.
- Answer saves are small single-document updates, and the 300 ms wait reduces how many are sent.
- Before the first large live test, Atlas must move off M0, because the shared tier has low throughput limits. Also run a k6 load test that simulates 300 students over 60 minutes (§10).

### 6.9 Question bank

- **Create and edit:**
  - rich text editor with image upload to the R2 public bucket under random, unguessable keys
  - options with images
  - correct option, explanation, classification and difficulty
  - default marks and negative marks
- **Bulk import (CSV/XLSX):**
  - Columns: `exam, subject, chapter, topic, difficulty, question, option_a..option_d (or more), correct (A–D), explanation, marks, negative_marks, image_url?`
  - A preview shows errors for each row before saving. Missing chapters or topics are created only if the importer ticks "create missing".
- **Export** a filtered list to CSV/XLSX in the same format.
- **Search and filter** by classification, difficulty, text, author and date.
- **Versioning:** each edit increases `version` and saves a snapshot to `questionHistory`.
- **Delete:** a question used in any test is archived rather than deleted.
- **Teachers** can only create and edit questions in their assigned subjects.
- Maths and formulas are handled with images in Phase 1. LaTeX can be added later if needed.

### 6.10 Study materials

- **Upload:** the admin or teacher (for their assigned subjects/batches) picks a PDF.
  - The browser asks `/api/uploads/presign` for a link, then uploads directly to the **private** R2 bucket.
  - The material record is then saved with its classification and batches.
- **Download:** `GET /api/materials/[id]/download` checks enrolment (or `isFree`) and returns a **5-minute signed URL**. Paid files never have a public URL.
- File type is limited to PDF and size to 50 MB.

### 6.11 Space left for recorded lectures (Phase 2)

The structure already supports Course → Batch → Subject → Chapter → Topic. Phase 2 adds:
- a `lectures` collection holding the video provider's asset ID, status (draft/pending/published), attachments and order
- a `lectureProgress` collection

No Phase 1 data will need changing.

### 6.12 Notifications

**Email (Gmail SMTP), Phase 1 triggers:**
- registration / welcome
- OTP
- payment confirmation + course activation
- offline payment recorded
- class rescheduled or cancelled (affected batches only)
- new live test published (affected batches)
- course expiring in 7 days (from the daily scheduled function)

**Gmail limit (about 500 recipients/day):**
- Bulk sends go through a simple `emailQueue` collection, drained by the scheduled function under a daily cap.
- OTPs and payment emails always go first.
- When volume outgrows Gmail, only the transport needs changing (to SES or Resend).

**In-app:** announcements and alerts on the dashboard home page.

### 6.13 Teacher dashboard (`/teacher`)

- Assigned batches and subjects
- Class schedule (read-only in Phase 1)
- Upload and manage study materials
- Question bank (own subjects)
- Create and manage tests for their batches, including releasing answers
- Batch performance reports (§6.15)

### 6.14 Admin dashboard (`/admin`)

**Overview:** new registrations, revenue (today/month), active enrolments, upcoming classes and tests, recent payments.

| Area | What the admin can do |
|---|---|
| Students | List, search and filter (exam, city, batch, status); view a profile with enrolments, payments and results; create, edit, suspend; assign batches |
| Teachers | Create a teacher login, link it to a faculty profile, assign batches and subjects |
| Academic setup | Manage exam categories, subjects, chapters and topics |
| Courses and batches | Create and edit, set price, MRP and validity, assign faculty, publish |
| Enrolments | Grant, extend, suspend, move, refund |
| Payments | All transactions with filters, record offline payments, receipts, CSV export |
| Live classes | Create, reschedule, cancel |
| Study materials | Manage all |
| Question bank and tests | Manage all; publish and close tests; release answers |
| Results | View by test and by batch, export |
| Website content | Hero banners, about, vision/mission, why choose, faculty profiles, testimonials, results, free resources, FAQs, announcements, contact and WhatsApp settings |
| Enquiries and feedback | View and change status |
| Audit log | Read-only, filterable |
| Settings | Feature flags, default validity, email sender |

### 6.15 Performance and reports

- **Student:** described in §6.6.
- **Teacher / admin, per batch:**
  - for each test: average, highest, lowest, attempted count and score distribution
  - a "needs attention" list of students below a set percentage across the last N tests
  - subject- and chapter-wise batch accuracy
- Reports are calculated with MongoDB aggregation pipelines when requested. Results can be cached once data grows.

---

## 7. Design system

**Approach:** take layout and interaction patterns from Adda247 (exam-category navigation, course cards), Physics Wallah (batch-focused dashboard, faculty cards), Udemy (course detail layout) and Testbook-style exam screens (palette and timer). Nothing is copied directly.

**Colours (initial):**

| Name | Hex | Use |
|---|---|---|
| Navy 900 | `#0B1F3A` | Headers, hero sections, footer |
| Navy 700 | `#16325C` | — |
| Navy 50 | `#EEF2F8` | — |
| Gold 500 | `#C9A227` | Primary buttons, highlights |
| Gold 300 | `#E6C65C` | — |
| Gold 50 | `#FBF6E6` | — |
| Neutral greys | — | — |
| Success / warning / error | — | Status colours, kept separate from the brand colours |

Contrast must meet WCAG AA. Gold text on white is not used for body text.

**Fonts:** Plus Jakarta Sans (headings) and Inter (body), served through `next/font`.

**Logo:**
- A single `<Logo />` component reads `/public/brand/logo.svg` (and `logo-dark.svg`).
- Until the real logo arrives, a placeholder wordmark "AIMERS by Armaan Sood" fills the slot.
- The favicon and Open Graph images use the same files.

**Responsive:**
- Designed mobile-first, with breakpoints at 640, 768, 1024 and 1280 px.
- Dashboards use a sidebar on desktop and a bottom tab bar on mobile.

**Accessibility:** semantic HTML, keyboard-navigable exam screen, visible focus states, alt text required on uploaded images.

---

## 8. Security and privacy

- Role and ownership checks on the server for every route (§4). Zod validation on every input.
- Session cookies: httpOnly, Secure, SameSite=Lax. Mutating routes check the request origin.
- Payments: prices calculated on the server, signatures verified for both checkout and webhooks, activation that can safely repeat.
- Exams:
  - correct answers are never sent to the browser while an attempt is in progress
  - answer reveal is controlled by the result policy
  - deadlines are enforced by the server
  - unique indexes prevent duplicate attempts and submissions
- Files: private bucket, short-lived signed URLs, file type and size checks.
- Rate limits: OTP requests, OTP checks, enquiry form, order creation. Limits are counted in a MongoDB collection with TTL indexes, so no Redis is needed.
- Secrets live only in Netlify environment variables, never in git.
- Audit log of every admin and teacher change.
- Privacy:
  - consent recorded at registration
  - guardian consent for minors (§6.2)
  - privacy policy, terms and refund policy pages
  - testimonials only published with `consentRecorded`
  - students can ask for their data or account to be deleted through support. The admin handles this manually in Phase 1.

---

## 9. Reliability and operations

### 9.1 Error handling
- One consistent API error format: `{ error: { code, message } }`.
- Common codes are `401`/`403`/`404`/`409` (conflict, e.g. already enrolled or already submitted)/`422`/`429`.
- The exam screen and checkout handle every failure explicitly: retry queue, "you're offline" banner, and "payment pending — we'll activate it as soon as Razorpay confirms".
- Sentry records exceptions on the server and in the browser.

### 9.2 Logging
- Structured logs for payment and webhook handling (order ID, payment ID, result).
- The webhook always responds with 2xx once the signature is valid, even if the event was already processed.

### 9.3 Scheduled function (`netlify/functions/scheduler`)
Runs every few minutes and does the following:
- exam auto-submit sweep
- drains the email queue (within the daily cap)
- daily: expiry reminders, marks expired enrolments, nightly backup export

### 9.4 Backups
- **On M0 (no Atlas backups):** a nightly export of the important collections (`users`, `enrolments`, `payments`, `attempts`, `questions`, `tests`) as compressed JSON to a private R2 `backups/` prefix, keeping 30 days. A restore script is kept in `scripts/`.
- **Before meaningful real data builds up (target: before launch or before the first large live test):** move to a paid Atlas tier with built-in backups and point-in-time restore.

### 9.5 Environments
- **Local:** `.env.local` with Atlas M0, Razorpay test keys and a test Gmail account.
- **Netlify:** deploy previews use test keys. The production deploy uses live keys.
- `scripts/seed.ts` loads the four exam categories, sample subjects, chapters and topics, and the first admin user.

---

## 10. Testing

| Level | Tool | What it covers |
|---|---|---|
| Unit | Vitest | `evaluate()`, deadline maths, validity maths, price calculation, permission helpers, CSV import parser |
| Integration | Vitest + mongodb-memory-server (replica set) | `activateEnrolment()` called twice by webhook and verify at once, giving one enrolment and one receipt. Attempt lifecycle: start, resume, save after deadline rejected, double submit, sweep. Access to materials and class links denied without enrolment. |
| End-to-end | Playwright | Register by OTP (captured from a test mailbox), buy with Razorpay test mode, see the course, join-link visible, take a test, see the result. Admin: record offline payment, student gets access. |
| Load | k6 | 300 virtual students in a 60-minute live test: start, save an answer every 20–40 s, submit. Run against a paid Atlas tier before the first large live test. |

---

## 11. Build order

Each step below gets its own implementation plan and is delivered working before the next one starts. The client asked on 2026-12-16 for the **public website to be built first**, followed by the internal areas.

1. **Public website, with the minimum foundation underneath it:**
   - Foundation: project setup, Tailwind + navy/gold theme, Logo slot, public layout (header, footer, WhatsApp button), Mongo connection, Mongoose models for the public content.
   - Pages: homepage (every section in §6.1), about, exam category pages, course list and course detail pages, faculty list and profiles, results/testimonials, free resources, test series and study material showcase pages, FAQ, contact with a working enquiry form (saved to `enquiries`), and legal pages.
   - SEO: metadata, sitemap, robots, structured data.
   - Content: every page reads from MongoDB through a small content layer (`lib/content`), filled by `scripts/seed.ts` with placeholder content. The admin content screens in step 3 then edit the same data, so no page has to be rewritten.
   - Buttons: "Login" and "Register" link to `/login` and `/register`, which are placeholder pages until step 2. "Buy Now" sends the student to login.
2. **Authentication and roles:** Better Auth email OTP, registration form (§6.2, including the guardian consent fields), role guards, student/teacher/admin layouts (empty shells), audit log, first admin user in the seed script.
3. **Admin: academic structure, catalogue and website content:** admin screens for exam categories, subjects, chapters, topics, courses, batches, faculty, testimonials, free resources, FAQs, site content sections, announcements and enquiries.
4. **Payments and enrolment:** Razorpay checkout, verify and webhook, `activateEnrolment()`, offline payments, receipts, validity, the student "My Courses" page, payment history, admin student and enrolment management, guardian consent gate.
5. **Live classes and announcements:** admin class screens, student timetable and join flow, announcements, emails on reschedule or cancel.
6. **Study materials:** R2 presigned upload and download, admin and teacher management, student materials page.
7. **Question bank:** create/edit, versioning, CSV/XLSX import and export, teacher scoping.
8. **Exam engine:** test builder (manual + random), exam screen, attempt lifecycle, auto-submit sweep, evaluation, results page and result policies.
9. **Reports and teacher dashboard:** student performance page, batch reports, teacher dashboard overview.
10. **Notifications and launch hardening:** email queue and scheduled jobs, expiry reminders, backups, Sentry, load test, Atlas tier upgrade, production Razorpay, domain and DNS on Netlify.

---

## 12. Assumptions and open items

**Assumptions** (can be changed):
- About 1,000 students in year one and about 300 in a live test at the same time.
- Classes are 1 hour or less.
- One price per course, with the batch chosen at checkout.
- Prices are in INR, with no installments.

**Needed from the client:**
1. Logo files (SVG preferred), and later banners and faculty photos.
2. Course list with prices, validity, batches and syllabus; faculty details; testimonials with recorded consent.
3. Razorpay account with KYC completed (live keys) and a webhook secret.
4. Whether Aimers is GST-registered (decides receipt vs. tax invoice format).
5. Wording of the privacy policy, terms and refund/cancellation policy, ideally reviewed by a lawyer, especially the rules for minors' data.
6. Domain name.
7. WhatsApp support number, social media links, contact details.
8. A dedicated Gmail account for SMTP (with 2-Step Verification and an App Password) and one for hosting Meet classes. These can be the same account.
9. Confirmation that the founder agrees recorded lectures move to Phase 2.
