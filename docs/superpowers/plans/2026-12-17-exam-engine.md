# Exam Engine (Step 8) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Admins and teachers build tests from the question bank, by hand or at random, and publish them to batches. Students take them on a server-timed exam screen that saves every answer, survives reloads and lost connections, and submits itself when time runs out. Results follow each test's result policy.

**Architecture:**
- **Models:** `Test` (details, sections, timing, result policy, status) and `Attempt` (a student's sitting: shuffled order, saved answers, deadline, result).
- **`lib/exams/`:**
  - `evaluate.ts`: a pure function with thorough unit tests
  - `builder.ts`: drafts, sections, manual and random picking, swap, publish (which snapshots each question), close, duplicate, release answers, teacher scope
  - `attempts.ts`: eligibility, start/resume, save answer, submit, finalise on read, sweep
  - `views.ts`: student lists, the exam payload with no answers, results limited by policy
- **The server controls time:**
  - `deadline = min(start + duration, windowEnd)`.
  - Saves are conditional updates on `status: in_progress` and `now ≤ deadline + 15 s`.
  - Submit is one atomic status flip, then evaluation; a repeat returns the stored result.
  - Any read of an expired attempt finalises it. A scheduled Netlify function calls `POST /api/cron/exam-sweep` (protected by `CRON_SECRET`) every 5 minutes for anything left over.
- **Exam screen:** `/exam/[attemptId]`, a distraction-free layout outside the dashboard shell. A client component counts down using the server clock offset, saves 300 ms after each click, keeps unsent saves in `localStorage` and retries them, and submits at zero.

**Tech Stack:** Next.js 16.5 route handlers and server actions, Mongoose, Zod 4, Vitest, Playwright. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-16-aimers-platform-design.md` §5.5 (tests, attempts), §6.8, §6.13, §6.14, §11 step 8.

## Global Constraints

**Test settings**
- Test types: `live | practice | chapter | topic | subject | mock | pyq | special`, labelled "Live test", "Practice test", "Chapter test", "Topic test", "Subject test", "Mock test", "Previous year paper" and "Special test".
- Duration 5–300 minutes. Attempts allowed 1–20. Optional window start and end; the end must be after the start and the window at least as long as the duration.
- Result policy: the score is always shown at once. Answers and explanations are shown `immediate`, `after_window` (after the window end, or at once if there is no window), or `manual`, when staff release them.
- Sections: 1–10, each with a name, marks per question (0.25–100) and negative marks (0–100, in steps of 0.25). At most 300 questions per test.

**Lifecycle**
- Status is `draft → published → closed`.
- Questions can be changed only in a draft.
- A published test can go back to draft only while nobody has attempted it.
- Closed tests take no new attempts; attempts already in progress may finish.
- Duplicate copies the settings and questions into a new draft, taking the latest version of each question.
- Publishing copies each question's current content and version into the test. Archived questions can't be published.

**Access**
- Students need an active, in-date enrolment in one of the test's batches, or a free test. Batches are required unless the test is free.
- Teachers create tests only for their assigned batches, using questions from their subjects. They can edit, publish, close and release only tests they created, and can see tests (and results) for their batches.
- Admins can do everything.

**Attempts**
- Attempt numbers start at 1.
- Questions are shuffled within sections and options within questions, if the test says so. The order is stored per attempt.
- Every save checks that the chosen option belongs to the question.
- The exam payload never contains `correctOptionId` or explanations.

**Exam screen**
- Header with the test name and countdown; warnings at 5 minutes and 1 minute, announced politely to screen readers.
- Palette states: not visited, not answered, answered, marked, answered and marked. On small screens the palette is a slide-up drawer.
- Buttons: Previous, Save & Next, Mark for review & Next, Clear response, Submit (opens a dialog summarising answered, unanswered and marked questions).

**Shared rules from earlier steps:** contrast ≥ 4.5:1, 44px targets, labelled fields, audit on staff changes, and the admin action pattern.

**Commits** end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

---

### Task 1: Models and pure evaluation
- Create:
  - `lib/db/models/{test,attempt}.ts`
  - `lib/exams/{labels,evaluate}.ts`
- Test: `tests/unit/evaluate.test.ts`:
  - correct, incorrect and unanswered
  - negative marks
  - section, subject and chapter breakdowns
  - percentage rounding
  - pass and fail
  - an unknown option counts as unanswered
  - time taken
  - an empty test

### Task 2: Test builder service
- Create `lib/exams/{schema,builder,scope}.ts`.
- Test: `tests/integration/exams-builder.test.ts`:
  - details validation
  - manual add without duplicates
  - random picks follow the distribution, never repeat and skip archived questions; the shortfall is reported
  - swap
  - publish snapshots, and later bank edits don't change the test
  - publish is refused with an empty section or an archived question
  - unpublish only without attempts
  - close
  - duplicate
  - release answers
  - teacher scope

### Task 3: Attempt lifecycle, API routes, sweep
- Create:
  - `lib/exams/{attempts,views}.ts`
  - `app/api/tests/[id]/attempts/route.ts`
  - `app/api/attempts/[id]/route.ts`
  - `app/api/attempts/[id]/answers/[questionKey]/route.ts`
  - `app/api/attempts/[id]/submit/route.ts`
  - `app/api/cron/exam-sweep/route.ts`
  - `netlify/functions/exam-sweep.mts`
- Test: `tests/integration/exams-attempts.test.ts`:
  - eligibility: enrolment, free test, window and attempts left
  - starting again resumes the attempt; two simultaneous starts create one attempt
  - the deadline is capped by the window end
  - the payload has no answers
  - saves are repeat-safe, refused after the grace period, and refuse options from another question
  - submitting twice evaluates once
  - an expired attempt is finalised on read
  - the sweep finalises in batches
  - result visibility for each policy

### Task 4: Staff screens
- Create:
  - `components/exams/*`
  - `lib/exams/form-action.ts`
  - `app/{admin,teacher}/tests/{page,actions,new/page,[id]/page,[id]/add/page,[id]/results/page}.tsx`
- Modify: admin and teacher nav and home.

### Task 5: Student screens and exam screen
- Create:
  - `app/student/tests/{page,[id]/page}.tsx`
  - `app/exam/[attemptId]/{layout,page}.tsx`
  - `app/student/attempts/[id]/page.tsx` (results)
  - `components/exams/exam-screen/*`
- Modify: student nav and home.

### Task 6: End-to-end tests, docs, verification
- Create `tests/e2e/exams.spec.ts` (desktop):
  1. The admin builds a test with a random section and a manual question, then publishes it.
  2. The student starts it and answers; a reload keeps the answers and the timer.
  3. The student submits; the score is shown and answers are hidden under the manual policy.
  4. The admin releases answers; the student now sees them.
  5. A second start is refused once the attempts are used.
- Also add a mobile check: the palette drawer opens.
- Update the README (Tests section, `CRON_SECRET`) and `.env.example`.
- Run the full checks: lint, typecheck, `npm test`, Playwright and the production build.
