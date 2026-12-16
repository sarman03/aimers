# Study Materials (Step 6) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Admins and teachers upload PDFs (notes, practice papers, previous years' papers and so on) for batches and subjects. Students browse the materials of their batches, plus free ones, and download them through short-lived signed links. Paid files never get a public URL.

**Architecture:**
- **Storage drivers:** `lib/storage/` exposes one interface: `presignPut`, `presignGet`, `head`, `readStart` and `remove`. There are two drivers:
  - **`r2`:** Cloudflare R2 through its S3 API, signed with `aws4fetch`. It is used when `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` and `R2_BUCKET` are set.
  - **`local`:** files live under `.data/storage/` (git-ignored). Upload and download URLs point at `/api/storage/local`, carry an HMAC signature and an expiry, and behave like presigned R2 URLs. Production refuses this driver, so a missing R2 configuration fails loudly (the same as SMTP).
- **Uploads never pass through a function:**
  1. The browser asks `POST /api/uploads/presign` (admin or teacher only; PDF only; at most 50 MB) for an upload URL.
  2. The server records an `UploadIntent` (key, user, size, expiry) and returns the URL.
  3. The browser `PUT`s the file straight to storage, with a progress bar.
  4. The server action that saves the material checks the intent belongs to the user, that the object exists with the declared size, and that the file starts with `%PDF-`. Only then does it create the `Material`.
- **Downloads:** `GET /api/materials/[id]/download` checks access and then redirects (302) to a 5-minute signed URL named after the material.

**Tech Stack:** Next.js 16.5 route handlers and server actions, Mongoose, Zod 4, `aws4fetch` (new, MIT, about 65 KB), Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-16-aimers-platform-design.md` §2 (R2), §4 (request size limits), §5.4 (materials), §6.10, §6.13, §11 step 6.

## Global Constraints

- **Files:** PDF only, at most 50 MB, enforced at presign and checked again at save (size from `head`, magic bytes `%PDF-`).
- **Keys:** random and unguessable: `materials/<yyyy>/<24 random base64url chars>.pdf`.
- **Signed URLs:** upload URLs live 15 minutes and download URLs live 5 minutes. A material's `fileKey` is never sent to the browser.
- **Access rules:**
  - Free materials: any signed-in user.
  - Paid materials: a student needs an active, in-date enrolment in one of the material's batches.
  - Teachers: their own uploads, or materials for their assigned batches.
  - Admins: everything.
  - Only published materials are visible to students.
- **Teacher scope:** a teacher may upload only for batches and subjects in their `TeacherAssignment`s, and may edit or delete only what they uploaded.
- **Material types:** `notes | practice_paper | pyq | important_questions | revision | other`, labelled "Notes", "Practice paper", "Previous years' papers", "Important questions", "Revision sheet" and "Other".
- **Shared rules from earlier steps:** contrast ≥ 4.5:1, 44px targets, labelled fields, the admin action pattern, and audit on every staff change.
- **Commits** end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

---

### Task 1: Storage drivers, presign route, local storage route

**Files:**
- Create:
  - `lib/storage/{types,local,r2,index}.ts`
  - `app/api/storage/local/route.ts` (PUT and GET with signature checks; returns 404 when the r2 driver is active)
  - `lib/db/models/upload-intent.ts` (key unique, user, size, contentType, expiresAt with a TTL index of 1 day)
  - `lib/storage/uploads.ts` (`createUploadIntent(user, {fileName, size, contentType})` and `claimUpload(user, key)`)
  - `app/api/uploads/presign/route.ts`
- Modify: `.gitignore` (`.data/`), `.env.example` (R2 variables), `package.json` (`aws4fetch`)
- Test: `tests/integration/storage.test.ts`. It covers:
  - local round trip: presign PUT, upload, head, readStart, presign GET
  - bad and expired signatures are refused
  - the R2 driver's presigned URLs contain a SigV4 query and the right host
  - intents refuse non-PDF, files over 50 MB and students
  - `claimUpload` rejects another user's key, a missing object, a size mismatch and non-PDF bytes, and works once

### Task 2: Materials model, service and access

**Files:**
- Create:
  - `lib/db/models/material.ts`
  - `lib/materials/materials.ts`, exporting:
    - `materialSchema`
    - `createMaterial(actor, input)`, `updateMaterial(actor, id, input)`, `deleteMaterial(actor, id)`, which removes the object
    - `listMaterialsForStaff(actor, filters)`, `getMaterialForStaff(actor, id)`
    - `materialFormOptions(actor)`: batches, subjects, chapters and topics, scoped for teachers
  - `lib/materials/access.ts`, exporting `canDownload(user, id)` and `listMaterialsForStudent(studentId, filters)`
  - `app/api/materials/[id]/download/route.ts`
- Test: `tests/integration/materials.test.ts`. It covers:
  - the schema
  - teacher scope: an unassigned batch or subject is refused, and so are edits to someone else's upload
  - delete removes the file
  - the student list shows their batches plus free materials, and only published ones
  - `canDownload` for every role

### Task 3: Admin and teacher screens

**Files:**
- Create:
  - `components/materials/{material-form,upload-field}.tsx` (`upload-field` uses XHR PUT with a progress bar and a cancel button)
  - `app/admin/materials/{page,actions,new/page,[id]/page}.tsx`
  - `app/teacher/materials/{page,actions,new/page,[id]/page}.tsx`
- Modify: admin nav and home, teacher nav and home

### Task 4: Student materials page

**Files:**
- Create: `app/student/materials/page.tsx`, with filters for course, subject and type plus a search box, and cards showing type, subject › chapter, size and a Download link
- Modify: student nav, home and course page cards

### Task 5: End-to-end tests, docs, verification

- Create `tests/e2e/materials.spec.ts` (desktop):
  1. The admin uploads a small PDF for the enrolled student's batch.
  2. The student sees it, and the download redirects to a signed URL that returns the PDF.
  3. A student of another batch gets "no access".
- Update the README: a Study materials section, plus R2 setup in Deploying.
- Run the full checks: lint, typecheck, `npm test`, Playwright and the production build.
