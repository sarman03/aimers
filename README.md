# Aimers by Armaan Sood

Online coaching platform for PAU CET, BSET, PPMET and nursing entrance examinations.

- Design: [`docs/superpowers/specs/2026-12-16-aimers-platform-design.md`](docs/superpowers/specs/2026-12-16-aimers-platform-design.md)
- Plans: [`docs/superpowers/plans/`](docs/superpowers/plans/)

## Stack
Next.js 16 (App Router, Cache Components) · TypeScript · Tailwind CSS 4 · MongoDB Atlas (Mongoose) · Netlify

## Local setup
1. `npm install`
2. `cp .env.example .env.local` and set `MONGODB_URI` (an Atlas M0 cluster is fine for development).
   Optionally set `SEED_WHATSAPP_NUMBER`, `SEED_CONTACT_PHONE` and `SEED_CONTACT_EMAIL`.
3. `npm run seed`: inserts placeholder categories, courses, FAQs and site content. Safe to re-run; it never overwrites existing data.
4. `npm run dev` and open http://localhost:3000

## Scripts
| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / serve (**needs a reachable, seeded `MONGODB_URI`**, because pages are pre-rendered from the database) |
| `npm test` | Unit + integration tests (in-memory MongoDB; no setup needed) |
| `npm run test:e2e` | Playwright tests: start their own seeded in-memory database and dev server on port 3100 |
| `npm run lint` / `npm run typecheck` | Static checks |
| `npm run seed` | Seed the database in `.env.local` |
| `npm run restore -- --day <date>` | Inspect or restore a nightly backup (see Backups) |

## How caching works
Pages are pre-rendered and cached. Content functions in `lib/content/` use `"use cache"` with a cache tag (`site-content`, `catalog`, `people`, `resources`, `announcements`), and the admin panel refreshes the relevant tag immediately after each edit. Most content keeps a one-hour lifetime, so edits made directly in the database appear within an hour. The announcement bar uses the `minutes` profile so scheduled announcements start and end on time; as a result, public pages regenerate at most once a minute while they are being visited.

## Replacing the logo
The logo lives in `public/brand/`: `logo.png` (navy lettering, for white backgrounds) and `logo-light.png` (the original white artwork, for navy backgrounds), both 341×240. The browser tab icon (`app/favicon.ico`, `app/icon.png`, `app/apple-icon.png`), the app icons (`public/brand/icon-192.png`, `icon-512.png`) and the link preview image (`public/brand/og.png`) are made from the same artwork. To change the logo, replace these files and keep the proportions, or adjust the sizes in `components/brand/logo.tsx`.

## Accounts and login
Students, teachers and admins all log in with just their email and password. Emailed 6-digit codes are used only to sign up (they prove the email address), to replace a forgotten password at `/forgot-password`, and to leave a device that is out of reach (below). Students choose a password when they sign up and are logged in as soon as they enter the code. A teacher created by an admin is emailed a temporary password at once (sent directly, never queued or stored); after logging in with it, the dashboard asks for their own password before anything else. The admin can email a new temporary password from the teacher's page. Other accounts an admin creates (students from offline payments or grants) start without a password and set one at `/forgot-password`. Setting a new password signs out every other device.

**One device at a time (students only):** while a student is logged in, logging in on another device or browser is refused until they log out of the first. If they can't reach it, the login page emails a code (after the right password) that logs the first one out; "Forgot password" does the same, and an admin can use "Log out device" on the student's page. A different browser on the same phone counts as another device. The rules are in `lib/auth/single-login.ts`. Run `npm run sign-out-students` once after this first goes live, with the production `MONGODB_URI` in `.env.local`: students already logged in on two devices otherwise stay logged in on both.

Passwords are 8 to 128 characters and stored hashed; repeated wrong passwords are blocked for 15 minutes. Better Auth's own endpoints under `/api/auth` are closed except `/ok` and `/get-session`: logging in happens only through the site's forms, which apply those limits.

Codes last 10 minutes, are stored hashed, and lock after 5 wrong tries. A new code can be requested once a minute and at most 10 times an hour per email (plus a per-IP limit, `OTP_IP_HOURLY_LIMIT`, default 30). Sessions last 30 days. After login each role lands on its own area: `/student`, `/teacher` or `/admin`.

Set `BETTER_AUTH_SECRET` (any long random string, e.g. `openssl rand -base64 32`) and `BETTER_AUTH_URL` (the site URL; `http://localhost:3000` locally) in `.env.local`.

**Logging in locally without Gmail.** If `SMTP_USER`/`SMTP_PASS` are not set, emails are not sent. They are saved to a dev outbox instead: open `http://localhost:3000/api/dev/outbox?to=you@example.com` to read the latest one. The outbox is disabled whenever SMTP is configured and always in production.

**Setting up Gmail SMTP.**
1. Turn on 2-Step Verification for the Gmail account that will send the emails.
2. Create an App Password: Google Account → Security → App passwords.
3. Set `SMTP_USER` (the Gmail address), `SMTP_PASS` (the 16-character App Password) and `EMAIL_FROM` (e.g. `Aimers <aimers@gmail.com>`).
Gmail allows about 500 emails a day on a personal account, which is ample for sign-up and password codes at launch.

**Sending through Resend instead (recommended).** Gmail-sent emails that link to the site often land in spam. Resend sends from the site's own domain:
1. Make a free account at resend.com, add the domain, and add the DNS records it shows (DKIM, plus an MX and SPF record on the `send` subdomain) where the domain is managed. Leave the domain's existing records alone.
2. Create an API key with sending access.
3. Set `SMTP_HOST=smtp.resend.com`, `SMTP_USER=resend`, `SMTP_PASS` (the API key), `EMAIL_FROM` (e.g. `Aimers <noreply@aimersbyarmaansood.com>`), `EMAIL_REPLY_TO` (an inbox that is read) and `EMAIL_DAILY_CAP=60`, because the free plan allows 100 emails a day.

**The first admin.** Set `SEED_ADMIN_EMAIL` and `SEED_ADMIN_NAME`, then run `npm run seed`. It creates that account as an admin (or promotes it if it already exists). The admin then sets a password at `/forgot-password` and logs in like everyone else. Teacher accounts are created from the admin panel, which arrives in step 4.

## Admin panel
Log in with an admin account (see "The first admin" above) and open `/admin`.

**What can be managed now:** students and their course access; payments; live classes; teachers; feedback; exam categories; subjects with their chapters and topics; faculty profiles; courses with their batches; website content; announcements; and enquiries.

**How changes go live:** saving refreshes the public pages straight away. New courses start hidden; tick "Published" when the course is ready. Unticking "Published" hides an item without deleting it.

**Deleting:** an exam category that still has courses, a subject used by a course, or a course that still has batches cannot be deleted; the message explains what to do instead. Deleting a subject or a chapter also deletes the chapters and topics inside it. Deleting a faculty profile removes it from every course.

**Syllabus:** kept per subject in each course. Tick the course's subjects and a box opens for each one: one topic per line. Unticking a subject and saving removes its syllabus from that course (the form asks first). Teachers write only the subjects they teach in that course (Teacher → My courses). The course page shows one part per subject; a subject with no topics yet is left out of it.

**Images:** faculty photos and course cover images accept JPG, PNG or WebP up to 4 MB. They are resized (faculty 800 px, covers 1600 px), converted to WebP with photo metadata removed, stored in MongoDB (`mediaimages`), and served from `/media/<id>` with a one-year cache. Replacing or removing an image deletes the old one. Step 6 may move images to file storage; pages only use the URL, so nothing else changes.

**Website** (`/admin/website`): seven text sections (homepage banner, about, vision and mission, why choose Aimers, contact details, social links, WhatsApp), plus FAQs, free resources and testimonials. Links must be a page path such as `/courses` or a full `https://` link; social links must start with `https://`. Leaving the WhatsApp number blank hides the WhatsApp button. In the About sections box, start each section with `# Title` and write its text below. Testimonials (a rank, a message in the student's own words, or both) appear on the homepage and `/results` once "Consent to publish is recorded" and "Show on the website" are ticked; until one is published, both places stay empty and unlinked.

**Free videos** (Website → Free resources, type "Free video"): paste a YouTube video's link, choose its group, and optionally its exam and length. The picture comes from YouTube and the video plays on our page. Videos show on `/free-resources` in display order, the first four on the homepage, and up to six on their exam's page. The "Subscribe" buttons appear once the YouTube channel is saved under Social links. `npm run add-free-videos` adds the 12 starting videos (`lib/seed/free-videos.ts`) to the database in `.env.local`; it never changes videos already there.

**Announcements** (`/admin/announcements`): the newest showing announcement for "Everyone" (pinned ones first) appears in a slim bar at the top of every public page. Start and end times are India time and take effect within about a minute (a visitor's open browser may keep its copy up to 5 minutes). Announcements for all students or chosen batches appear on those students' dashboards (home page and Announcements).

**Enquiries** (`/admin/enquiries`): messages from the Contact page, in New, Contacted and Closed tabs, with tap-to-call, WhatsApp and email links and a note only admins see. The admin home shows how many are new.

**Payments** (`/admin/payments`): every online and offline payment, filtered by status and searchable by student name, email, receipt number or reference. "CSV" downloads the current view for a spreadsheet. **Record offline payment** is for bank transfers, UPI to the institute's account, or cash. If no account uses the email, enter the student's name and one is created; they log in with that email. Tick one or more courses, or press "All courses". Saving activates them for their full validity (or extends existing access), creates a numbered receipt, and emails the student. The overview shows revenue today and this month, active enrolments and recent payments.

**Students** (`/admin/students`): search by name, email, mobile or city. A student's page shows their details, their courses and their payments. For each course you can change the end date, suspend or reactivate it, move it to another batch of the same course, or mark it refunded (access is removed; send the money back from your bank or payment app). "Give free access" enrols a student without a payment, for example a scholarship. "Suspend account" signs the student out and blocks login. "Log out device" (shown while they are logged in) lets them log in on another device.

**Calendar** (`/admin/calendar`, `/teacher/calendar`, `/student/calendar`):
- **Views:** day, week (starting Monday) and month, in India time. Phones open on Day; a computer opens on Week. The address holds the view and filters, so it can be bookmarked.
- **Admins** see every class and test, and filter by teacher, course, batch, subject, classes or tests, and status. In Day view each teacher has a column. "Teacher" finds a teacher's classes, and the tests made with their login. Declined requests are hidden unless "Status" is "All, even declined".
- **Making changes:** clicking a free time opens the class form with the time (and teacher) filled in. Clicking an item opens a side panel to approve, decline, reschedule or cancel, under the same rules as Live classes below. Teachers can change only the classes they asked for; students can only look and join.
- **Not included:** dragging to reschedule, and Google Calendar sync.

**Repeating classes** (tick "Repeat every week" when scheduling):
- **Scheduling:** choose the days and a last date up to 6 months away; the form shows the classes it will make. Dates that clash are listed, and can be left out (an admin can also keep them). All classes share one meeting link, so create it as a repeating event in Google Calendar.
- **Each date is an ordinary class.** The classes only share a `series` id (`lib/classes/series.ts`).
- **Changing:** editing, rescheduling and cancelling ask "Only this class" or "This and all later classes". Later classes move by the same number of days to the same new time. Edits copy only what was changed. Students get one notice and one email for the whole change.
- **Teachers** request a whole set at once; the admin approves or declines it in one go.
- **Not included:** every second week or monthly, a holiday list, and repeating tests.

**Live classes** (`/admin/classes`):
- **Scheduling:** first create the meeting in the Aimers Google account (Calendar → New event → Add Google Meet; keep "Quick access" off so outsiders must be admitted). Then choose "Schedule class": pick the batches, subject (chapter and topic optional), teacher, start time (India time), duration (15–60 minutes; the free Meet plan ends calls at 60) and paste the Meet link.
- **Changing:** editing changes everything except the time. To change the time, use **Reschedule**: the old time is kept, and students in those batches get a dashboard notice and an email. **Cancel** works the same way. A cancelled class stays listed (students see "Cancelled") and can be deleted later.
- **Joining:** students never see the link itself. Their Join button goes to `/api/classes/<id>/join`, which checks they have active access to one of the class's batches and that it's between 15 minutes before the start and the end, then opens Meet. Teachers can open their own classes at any time before the end.
- **Attendance:** free Meet can't report who attended, so each student's click on Join is recorded (first click time and count) and used as a suggestion. Once the class has started, its teacher or an admin opens the attendance sheet ("Take attendance" on the teacher's class list or the admin class page): it lists every student enrolled in the class's batches while it ran, filled in as present (joined by 10 minutes after the start), late (joined later) or absent (no click). They correct it and save; saving again replaces the marks. Students see Attended, Attended late or Missed on each class and their attendance rate on the Classes page; batch reports show each student's attendance and add it to the CSV.

**Teachers** (`/admin/teachers`): one page per teacher with their photo, website profile (About page, course pages, `/faculty/<slug>`) and login. The login email is optional and can be added later; the teacher then gets an email asking them to set their password, and you can assign the batches and subjects they teach. A teacher sees classes taught under their faculty profile or held for their batches. Only admins schedule classes for now.

**Feedback** (`/admin/feedback`): star ratings and comments from the student Support page, optionally about one of their courses or a recent class. Mark each one reviewed and keep a private note. A student can send at most 5 a day.

Every change made in the admin panel is recorded in the audit log (`auditlogs`).

## Dashboards
**Students** (`/student`): the home page shows the next live class with its Join button, the latest announcements, course expiry warnings and links. Other pages: My courses, Classes (Upcoming, Next 7 days and Past, grouped by day), Tests and results, Announcements, Study material, Payments and Support (WhatsApp, the contact form and feedback).

**Teachers** (`/teacher`): their batches with subjects and active student counts, and upcoming classes. Classes has the full schedule (read-only) with "Open meeting". Study material lets them upload files for their own batches and subjects, Question bank lets them write and import questions in the subjects they teach, and Tests lets them build tests for their batches and see results.

**Emails about class changes** go through the email queue (see Notifications and the scheduler).

## Study materials
Admins (`/admin/materials`) and teachers (`/teacher/materials`) upload files: notes, practice papers, previous years' papers, important questions and revision sheets, each for a subject (and optionally a chapter and topic) and one or more batches.

- **Who sees what:** students see published materials for batches they have an active enrolment in, plus anything marked free. Teachers can add materials only to their assigned batches, for a subject they teach there, and can edit or delete only their own uploads. Admins manage everything; an admin can also post a free material with no batch (for example a syllabus).
- **Files are private.** The browser uploads straight to storage through a 15-minute upload link, so large files never pass through a Netlify function. Before saving, the server checks that the link was issued to that user, that the upload finished at the declared size, and that the file's contents match its type. PDF, JPG, PNG, WebP and TXT, up to 50 MB (the list is in `lib/storage/formats.ts`): only what the on-site viewer can show. Older Word, PowerPoint, Excel and ZIP uploads are hidden from students until staff replace them with a PDF.
- **Reading:** students open a material at `/student/materials/<id>`. The viewer asks `/api/materials/<id>/view` for a link that works for one minute, fetches the file and draws it on the page with the student's name, email and the date across it. There is no download or print button, and right-click, selecting, printing and saving shortcuts are blocked; the page blurs when the window loses focus. An expired enrolment stops access at once. This deters copying but can't prevent it: a website can't block screenshots, and a technical user can still extract a file their browser has received.
- **Downloads are for staff:** `/api/materials/<id>/download` checks access and redirects admins and teachers to a 5-minute link; students are sent to the viewer.
- **PDF viewer files:** `scripts/copy-pdfjs.mjs` copies pdf.js's worker, fonts and image decoders from `node_modules` to `public/pdfjs/<version>/` (git-ignored) after `npm install` and before each build. In production the bucket's CORS policy must allow `GET` from the site, or the viewer can't fetch files.
- **Storage:** Cloudflare R2 when the `R2_*` variables are set. In development and tests, files are kept in `.data/storage/` (git-ignored) and served through the same kind of signed, expiring links, so nothing changes when R2 is switched on.

## Recorded lectures
Admins (`/admin/lectures`) and teachers (`/teacher/lectures`) upload lecture videos; students watch them at `/student/lectures`.

- **Who sees what:** the same rules as study materials. Students watch published lectures for batches they have an active enrolment in, plus free ones. Teachers work only in their assigned batches and subjects and can edit or delete only their own uploads.
- **Recording:** free Google Meet cannot record, so teachers record their screen with a free recorder such as OBS and save it as MP4 (H.264). An hour at 720p is usually 300 to 600 MB. MP4, MOV or WebM, up to 2 GB. MKV is refused, because many phones and browsers can't play it; OBS turns it into MP4 with File, Remux Recordings. A lecture can be linked to a live class from the last 60 days, and students then see a Watch recording button on that class.
- **Uploads** go straight from the browser to storage, like study materials, through a one-hour upload link. The server checks the file's first bytes before saving.
- **Playback:** the player asks `/api/lectures/<id>/play` for a link that works for 4 hours, and fetches a fresh one if it expires mid-lecture. Students get 1× to 2× speed, resume where they stopped, and a Continue watching panel. A lecture counts as watched at 90%. The student's email floats over the video as a watermark, and the download button and right-click menu are turned off. None of this is DRM: a determined student can still screen-record. The watermark does not show in the browser's native full screen.
- **Watch progress** is saved every minute while playing, on pause, and when the tab is hidden. The admin and teacher list shows how many students have watched each lecture.
- **Cost:** R2 has no download fees. Storage is free up to 10 GB, then $0.015 per GB a month, rising to $0.0185 in 2027 (about 100 one-hour lectures is 30 to 60 GB, so under a dollar a month). Limits, costs and step-by-step R2 setup: [docs/video-storage-guide.md](docs/video-storage-guide.md).

## Question bank
Admins (`/admin/questions`) and teachers (`/teacher/questions`) write multiple-choice questions: 2 to 6 options with one correct answer, an optional explanation, images on the question and on each option, a subject (plus optional exam, chapter and topic), a difficulty, and default marks and negative marks.

- **Text and images:** question text is plain text with line breaks. Put formulas and diagrams in an image. Images get an unguessable link, so test questions can't be found before a test opens.
- **Versions:** every saved change increases the version and keeps the previous one under "Earlier versions". Tests copy the version they're built with, so later edits never change a published test.
- **Archive and delete:** archived questions leave the list and can't be added to new tests, and they can be restored. A question used in a test is archived instead of deleted.
- **Teachers** see and edit questions only in subjects they're assigned to, and can archive or delete only questions they wrote.
- **Import** (CSV or Excel, up to 1,000 questions per file): columns `exam, subject, chapter, topic, difficulty, question, option_a … option_f, correct, explanation, marks, negative_marks, image_url`. `correct` is a letter. Headers can use any case or spaces. A preview lists each row's problems before anything is saved, and rows with problems are skipped. Subjects and exams must already exist. Missing chapters and topics are created only if you tick the box. Download the template from the import page.
- **Export** downloads the filtered list in the same format (CSV or Excel), so a file can be exported, corrected and imported again. Option images aren't part of the file.

## Tests
Admins (`/admin/tests`) and teachers (`/teacher/tests`) build multiple-choice tests from the question bank; students take them at `/student/tests`.

- **Building:** set the details (type, batches or free, duration 5–300 minutes, attempts allowed, optional window and pass mark, shuffling, and when answers are shown), then add sections with their own marking (for example +4 / −1). Add questions by ticking them in the bank, or at random by subject, chapter, topic and difficulty. Each question can be moved, removed, or swapped for an unused one of the same subject, chapter and difficulty.
- **Publishing** copies every question as it is at that moment, so later edits in the bank never change a published test. Archived or deleted questions must be swapped out first. A published test can go back to draft only until someone attempts it; after that, close it and duplicate it. Closed tests take no new attempts, but attempts already running can finish.
- **Who can do what:** teachers make tests only for their batches, from the subjects they teach, and change only tests they made. They can view, duplicate and see results of other tests for their batches. Admins can do everything.
- **Taking a test:** the exam screen (`/exam/<attempt>`) has no site menus. The server keeps the time: the deadline is the start time plus the duration, or the window end if that comes first. Each answer saves straight away; if the connection drops, answers are kept on the device and sent when it comes back, and a reload or a second device continues the same attempt. The palette shows not visited, not answered, answered, marked, and answered and marked; on phones it opens as a drawer. Warnings come at 5 minutes and 1 minute, and the test submits itself at zero.
- **Results:** the score, right/wrong/skipped counts, time taken and breakdowns by section, subject and chapter are shown straight after submitting. Correct answers and explanations follow the test's setting: straight away, after the window closes, or when staff press "Release answers". Staff see every attempt with averages and the highest and lowest scores.
- **Time limits are enforced on the server.** Saves are accepted up to 15 seconds past the deadline to cover the network trip. Any attempt opened after its deadline is submitted at once, and the scheduler (`netlify/functions/scheduler.mts`) submits anything left over every 5 minutes through `POST /api/cron/tick`, protected by `CRON_SECRET`.

## Reports
- **Students** see `/student/performance`: tests taken, average score and accuracy, a score-over-time chart, accuracy by subject and chapter (weakest first) and every submitted attempt. The home page lists tests still to do.
- **Staff** see `/admin/reports` and `/teacher/reports` (teachers only for their batches). Each batch report counts only first attempts and shows a tests table with averages, a score distribution per test, accuracy by subject and chapter, a student-by-test grid, and **Needs attention**: students whose average over their last N tests is below a set percentage (defaults 3 tests and 40%). A test the student missed counts as 0% once it is closed or its window has ended.
- **Downloads:** "Download CSV" on a batch report (one row per student) and on a test's results page (one row per attempt). Spreadsheet formulas are blocked in text cells.
- The teacher and admin home pages show upcoming tests, the latest results and draft tests; the admin student profile lists the student's test results.

## Payments
**How students enrol:** the website shows no prices. "Enrol" on a course page opens `/student/enrol/<course>` (signed-out visitors first get a dialog to create an account or log in, then come straight back), which saves an enrolment request and opens WhatsApp with a message containing the student's details. The number is the one under Website > WhatsApp. The team shares the fee, collects it by QR, and gives access from the admin panel.

**Giving access:** open **Enrolment requests** (`/admin/enrolments`) and choose "Activate access". The payment form opens with the student and course filled in; tick the courses to unlock or press "All courses" (each published course's earliest open batch). One payment creates one receipt, however many courses it unlocks, and marks the student's requests for those courses as activated. Activated requests stay in the list, below the new ones and without buttons. Refunding any of those courses refunds the payment and removes all of them; to remove just one, suspend it. An offline payment while access is still active adds to the current end date.

**Receipts:** students open them from Payments, and admins from the payments list. "Print or save as PDF" uses the browser's print dialog. A receipt is not a GST tax invoice; if Aimers registers for GST, the format must change (GSTIN, SAC code, tax breakdown).

**Adding online payments later:** online checkout is off and has no page. `lib/payments/checkout.ts` (tested, unused) holds its rules. Add the keys from the Razorpay dashboard (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`). Then add a `razorpayGateway` next to `mockGateway` in `lib/payments/gateway.ts`, build a checkout page that opens Razorpay Checkout, and add the webhook route. Checkout rules, `activateEnrolment()` (which is safe to call twice, from the browser and the webhook), receipts and the admin screens stay as they are.

## Deploying to Netlify
1. Create a Netlify site from this repository (build command and publish directory come from `netlify.toml`).
2. Set environment variables: `MONGODB_URI`, `NEXT_PUBLIC_SITE_URL` and `BETTER_AUTH_URL` (both the site URL, e.g. `https://aimers.in`), `BETTER_AUTH_SECRET`, `SMTP_USER`, `SMTP_PASS` and `EMAIL_FROM`. Without the SMTP variables, production refuses to send email, so login codes would fail.
3. In MongoDB Atlas → Network Access, allow `0.0.0.0/0` (Netlify has no fixed IPs) and use a strong, database-specific user.
4. Create the study-material bucket in Cloudflare R2 (keep it **private**; no public access or custom domain). Create an R2 API token with Object Read & Write on that bucket only, and set `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` and `R2_BUCKET`. Under the bucket's CORS policy, allow `PUT` and `GET` from the site's origin with the `Content-Type` header, so browsers can upload directly (PDFs and lecture videos) and play videos. Production refuses to start uploads without these variables.
5. Set `CRON_SECRET` to a long random string (for example `openssl rand -hex 32`). The scheduler sends it to the app every 5 minutes; without it the scheduler is refused, so queued emails, reminders and backups never run and expired exam attempts are only submitted when someone next opens them.
6. Optional: `SENTRY_DSN` (error reports in Sentry) and `EMAIL_DAILY_CAP` (default 300).
7. Run `npm run seed` once against the production database (with `SEED_ADMIN_EMAIL` set, to create the first admin) before the first deploy.
8. Keep an eye on Netlify's monthly credits on the free plan.

Set every variable with **All scopes** (or at least Builds and Functions): the build reads the database, and the
pages and the scheduler read the variables when they run. Before going live, work through
[docs/launch-checklist.md](docs/launch-checklist.md).

## Notifications and the scheduler
- **Sent straight away:** login codes, and payment and enrolment confirmations (online and offline).
- **Queued:** the welcome email (first sign-in), class rescheduled or cancelled, new test for a batch (free tests don't email everyone), free access given by an admin, a new teacher account, "your access ends in N days", sent once 7 days before an enrolment ends (a renewal resets that reminder), and a class reminder about an hour before each live class to every student with active access to its batches. A class reminder links to the timetable, not the meeting link; it is withdrawn if the class is moved, cancelled or deleted (a moved class is reminded again for its new time), and it is dropped rather than sent once the class is over.
- **To the team (queued):** a student pressing "Enrol" (once per request, not for repeat presses) and every contact form message. They go to the contact email under Admin → Website → Contact details, or to all active admins if it is empty.
- **Look:** all emails share `lib/email/layout.ts`, which follows the website's colours and logo. The footer's phone, WhatsApp and email are filled in when the email is sent.
- **The scheduler:** `netlify/functions/scheduler.mts` calls `POST /api/cron/tick` every 5 minutes with `CRON_SECRET`. Each run finishes exam attempts whose time is up, queues reminders for classes starting within the hour, runs the daily jobs on the first run of each India-time day (expiry reminders, then marking ended enrolments as expired), saves one piece of the nightly backup, and sends queued email for up to 5 seconds.
- **Daily cap:** at most `EMAIL_DAILY_CAP` queued emails per India-time day (default 300), so Gmail's limit of about 500 recipients a day always leaves room for login codes and receipts. Anything over the cap goes out the next day. A failed send is retried after 5, 15 and 60 minutes, then given up and logged. Sent emails are kept for 30 days in the `emailqueues` collection.
- Moving to a bigger email service later (Amazon SES, Resend) only changes `lib/email/send.ts`.

## Backups
- Every night, after the daily jobs, the scheduler saves `users`, `enrolments`, `payments`, `attempts`, `questions` and `tests` as gzipped JSON to the private R2 bucket under `backups/<date>/`, one collection per run, and deletes days older than 30. In development they go to `.data/storage/backups`. In production nothing is saved until the R2 variables are set.
- **To restore:** `npm run restore -- --day 2026-12-17` shows what a backup holds. Add `--yes` to write it into the database at `RESTORE_MONGODB_URI`. This must be a new, empty database, never the live one; `--collection users` restores just one collection and `--replace` empties it first. Check the restored data, then point the site at it.
- These backups suit the free Atlas tier. Once real students and payments arrive, move to a paid Atlas tier, which has built-in backups and point-in-time restore.

## Error reporting
- Every server error is written to the function log as one `[error]` line with the page, its error code (digest) and the message. Browser errors are sent to `/api/client-errors` and logged the same way. If a page fails, the student sees an Aimers error page with the error code, which support can search for in Netlify's logs.
- Set `SENTRY_DSN` (a free Sentry project) to collect these errors in Sentry as well. Request headers, cookies and query strings are never sent.
- Every page carries security headers (no framing by other sites, nosniff, a strict referrer policy and permissions policy, and HSTS in production).

## Load test
Before the first big live test, after moving Atlas off the free tier:
1. Publish a test for a batch, then put the target site's `MONGODB_URI`, `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL` in `.env.load`.
2. `LOAD_TEST=1 node --env-file=.env.load --import tsx scripts/load/make-sessions.ts --test <test id> --count 300` creates 300 signed-in load-test students (`load-N@load-test.invalid`) and writes `scripts/load/kit.json`.
3. `k6 run -e BASE_URL=https://<site> -e MINUTES=60 scripts/load/exam.js`: each student starts the test, saves an answer every 20–40 seconds and submits. It passes if under 1% of requests fail and 95% of saves answer within 800 ms.
4. `LOAD_TEST=1 node --env-file=.env.load --import tsx scripts/load/make-sessions.ts --cleanup` removes the load-test accounts, enrolments and attempts.

## Content
All website content is edited in `/admin` (see above). Only the legal pages (privacy, terms, refund policy) are still edited in code.
Enquiries from the website are saved in the `enquiries` collection and handled in `/admin/enquiries`.
