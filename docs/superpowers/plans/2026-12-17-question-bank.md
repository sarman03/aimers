# Question Bank (Step 7) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Admins and teachers build a bank of multiple-choice questions, classified by exam, subject, chapter, topic and difficulty. Every edit is versioned. Questions can be imported from and exported to CSV/XLSX, and the bank can be searched and filtered. Step 8 (the exam engine) will build tests from these questions.

**Architecture:**
- **`lib/questions/`** holds the schema, the service (create, update with a history snapshot, archive, delete, list, get), the import pipeline (parse, then validate into an `ImportBatch` preview, then commit) and export (CSV/XLSX in the import format).
- **Teacher scope:** the subjects from a teacher's `TeacherAssignment`s.
- **Pages:** admin and teacher pages share components, which receive the base path and server actions as props (the same pattern as study materials).
- **Question images** use the existing image store (`MediaImage`, WebP via sharp) with a random **token**. URLs look like `/media/<id>-<token>`, so they can't be guessed from a neighbouring image's id. They are uploaded one at a time through `POST /api/uploads/image` (staff only), so a question with several option images never hits the server-action body limit.

**Tech Stack:** Next.js 16.5, Mongoose, Zod 4, `papaparse` (CSV, MIT), `read-excel-file` and `write-excel-file` (XLSX, MIT, small, maintained), Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-16-aimers-platform-design.md` §5.5 (questions, questionHistory), §6.9, §6.13, §11 step 7.

## Global Constraints

**Question content**
- Plain multi-line text with an optional image on the question and on each option. Maths and formulas go in as images (spec §6.9: "handled with images in Phase 1").
- A question has 2–6 options with exactly one correct option.
- Option ids are short random strings that stay stable across edits; the letters A–F are used only in import and export.
- Difficulty is `easy | medium | hard`. Default marks are 1 and default negative marks 0; tests override them per section in step 8.
- Limits: question text up to 5,000 characters, each option up to 1,000, the explanation up to 5,000.

**Classification**
- The subject is required. Exam category, chapter and topic are optional.
- The chapter must belong to the subject, and the topic to the chapter.

**Versioning and deletion**
- `version` starts at 1. A content or classification change saves the previous state to `QuestionHistory` and increases the version.
- Delete: a question used in any test (`tests.sections.questions.questionId`, from step 8) is archived instead. Archived questions are hidden from the default list and can be restored.

**Teachers**
- They can create questions only in subjects they're assigned to, and can edit any question in those subjects.
- They can archive or delete only their own questions.
- Admins can do everything.

**Import**
- Files are CSV or XLSX, at most 2 MB and 1,000 rows.
- Columns: `exam, subject, chapter, topic, difficulty, question, option_a … option_f, correct, explanation, marks, negative_marks, image_url`. Header case and spacing are ignored.
- A preview shows each row's errors. Nothing is saved until "Import N questions" is pressed. Rows with errors are skipped, and the preview says so.
- Missing chapters and topics are created only if "Create missing chapters and topics" is ticked. Subjects and exams must already exist.
- `image_url` must be an `https://` URL or a `/media/` path.

**Export**
- Uses the same columns, filtered like the list.
- CSV cells starting with `= + - @` are prefixed with `'` to stop spreadsheet formula injection.
- A template (headers plus one example row) is available.

**Shared rules from earlier steps:** contrast ≥ 4.5:1, 44px targets, labelled fields, audit on every staff change, and the admin action pattern.

**Commits** end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

---

### Task 1: Models, service, image tokens

**Files:**
- Create:
  - `lib/db/models/{question,question-history,import-batch}.ts`
  - `lib/questions/{schema,questions,scope,labels}.ts`
  - `app/api/uploads/image/route.ts`
- Modify:
  - `lib/db/models/media-image.ts`: optional `token`
  - `lib/media/images.ts`: `saveImage(..., { private: true })` returns `/media/<id>-<token>`, and `readImage` checks the token
  - `app/media/[id]/route.ts`
- Test:
  - `tests/integration/questions.test.ts`:
    - the schema rejects invalid input
    - create and update save versions and history
    - a classification check fails
    - teacher scope is enforced
    - archive works instead of delete when the question is used in a test
    - filters work
  - `tests/integration/images.test.ts`: a token-protected image is served only with its token

### Task 2: Import and export

**Files:**
- Create:
  - `lib/questions/{import,export}.ts`
  - `app/admin/questions/export/route.ts` and `app/teacher/questions/export/route.ts` (both call a shared handler)
- Test: `tests/integration/questions-import.test.ts`:
  - CSV and XLSX parse to the same rows
  - per-row errors are reported
  - "create missing" works
  - teachers are refused subjects they aren't assigned to
  - commit inserts and audits
  - export round-trips back through import
  - formula injection is escaped

### Task 3: Admin and teacher screens

**Files:**
- Create:
  - `components/questions/{question-form,question-image-field,question-preview,question-filters,questions-table,import-flow}.tsx`
  - `lib/questions/form-action.ts`
  - `app/admin/questions/{page,actions,new/page,[id]/page,import/page}.tsx`
  - the same files under `app/teacher/questions/`
- Modify: admin nav and home, teacher nav and home

### Task 4: End-to-end tests, docs, verification

- Create `tests/e2e/questions.spec.ts` (desktop):
  1. The admin creates a question with 4 options.
  2. The admin edits it; the version becomes 2 and the history shows version 1.
  3. The admin imports a CSV with one bad row; the preview shows the error and 2 questions are imported.
  4. Export downloads a CSV containing the imported questions.
- Update the README: a Question bank section.
- Run the full checks: lint, typecheck, `npm test`, Playwright and the production build.
