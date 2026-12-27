# Aimers launch checklist

Work through this before real students sign up and pay. Each item says who does it. Most items are settings in
Netlify, MongoDB Atlas, Google, Cloudflare and Razorpay; only Razorpay also needs code (item 6).

## 1. Netlify environment (owner)
- [ ] Every variable is set with **All scopes**: `MONGODB_URI`, `NEXT_PUBLIC_SITE_URL`, `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`, `CRON_SECRET`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` and `R2_BUCKET`. Optional: `SENTRY_DSN` and `EMAIL_DAILY_CAP`. With Resend also `SMTP_HOST`, `EMAIL_REPLY_TO`, and `EMAIL_DAILY_CAP=60` (see README).
- [ ] `NEXT_PUBLIC_SITE_URL` and `BETTER_AUTH_URL` are the final domain (`https://…`, no trailing slash). Change both and redeploy when the domain changes.
- [x] `SHOW_CODES_IN_BROWSER` is `false` in `lib/auth/testing-codes.ts`, so login codes are only emailed.
- [ ] **Before real students join:** change the admin password.
- [ ] Once, after the one-device rule goes live: run `npm run sign-out-students` against production (see README, Accounts and login).
- [ ] After a deploy: log in as admin and as a student, open the dashboards, and check that Netlify → Functions → `scheduler` shows a successful run every 5 minutes.

## 2. Email (owner)
- [ ] A dedicated Gmail account for Aimers with 2-step verification and an **App Password** (`SMTP_PASS`).
- [ ] `EMAIL_FROM`, e.g. `Aimers <aimers.classes@gmail.com>`.
- [ ] Send a login code to a Gmail and an Outlook address and check that it lands in the inbox, not spam.
- [ ] When daily email gets near 500, move to Amazon SES or Resend (only `lib/email/send.ts` changes).

## 3. Database (owner, with the developer)
- [ ] Atlas → Network Access allows `0.0.0.0/0`; the database user has a long random password used nowhere else.
- [ ] `npm run seed` has run against production, with `SEED_ADMIN_EMAIL` set to the first admin.
- [ ] **Before the first large live test, or once payments start:** move off M0 (the free tier) to a paid tier (Flex or M10) for throughput and built-in backups with point-in-time restore.
- [ ] Atlas alerts go to the owner's email (connections, disk, failed backups).

## 4. Files and backups (owner)
- [ ] The R2 bucket is private, its CORS allows `PUT` and `GET` from the site's domain, and the API token can only read and write that bucket.
- [ ] The day after launch, check that `backups/<date>/` holds 6 files. Then do a test restore into a scratch database with `npm run restore` (see the README) and look at the data.

## 5. Monitoring (owner)
- [ ] Optional but recommended: create a free Sentry project, set `SENTRY_DSN`, and add an alert rule that emails on new issues.
- [ ] Know where the logs are: Netlify → Logs → Functions. Search for `[error]`, or the error code a student reports.

## 6. Payments (developer, needs the owner's Razorpay account)
- [ ] Razorpay account activated (KYC done) and **test keys** shared with the developer.
- [ ] Developer adds the Razorpay gateway, browser checkout and the webhook route (README → Payments), and tests them with test keys: a successful payment, a failed one, and the webhook arriving before and after the browser.
- [ ] Webhook in the Razorpay dashboard: `https://<domain>/api/payments/webhook`, events `payment.captured` and `order.paid`, with its secret in `RAZORPAY_WEBHOOK_SECRET`.
- [ ] Switch to **live keys** on the production deploy only, then make one small real payment and refund it.

## 7. Domain (owner)
- [ ] Domain bought, added in Netlify → Domain management, and DNS pointed at Netlify (or Netlify DNS used). HTTPS certificate is active.
- [ ] Old `*.netlify.app` URL redirects to the domain (Netlify does this once the primary domain is set).
- [ ] Update `NEXT_PUBLIC_SITE_URL` and `BETTER_AUTH_URL`, add the domain to the R2 CORS policy, and redeploy.
- [ ] Search Console: add the domain and submit `https://<domain>/sitemap.xml`.

## 8. Content and legal (owner)
- [ ] Real course details, prices, batches, faculty photos and bios, results, testimonials (with consent recorded), FAQs, contact phone, email and WhatsApp number.
- [ ] Privacy policy, terms and refund policy reviewed by the owner (and a lawyer if possible). Add GST details if registered.
- [ ] Remove or unpublish any sample data from seeding.

## 9. Load test (developer, after item 3's tier upgrade)
- [ ] Run the k6 load test (README → Load test) with 300 students for 60 minutes against the production setup before real students use it, or against a copy. Under 1% of requests may fail, and 95% of saves must answer within 800 ms. Then run the cleanup.

## 10. Final checks (both)
- [ ] Register a new student (with a real email), buy a course, join a class link, open a study material PDF, take a test and see the result.
- [ ] Admin: record an offline payment and see the student get access; release answers for a test; download a batch report CSV.
- [ ] Phone check on Android Chrome and iPhone Safari: home, course page, login, dashboard and the exam screen.
