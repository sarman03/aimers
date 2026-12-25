# Test series, part 1: data, access and staff screens

> **For agentic workers:** use superpowers:executing-plans to work through this task by task.

**Goal:** Admins can create test series and give access to them, staff build series tests apart from chapter tests, and the right students can take them.

**Architecture:** A series is a `Course` with `kind: "test_series"` and one hidden batch, so enrolments, payments and teacher assignments work as they are. `lib/exams/access.ts` alone decides who can take a test. Staff get two menu items over the same test builder, told apart by `Test.area`.

**Tech stack:** Next.js 16.5.2, Mongoose, Zod, Vitest (in-memory MongoDB), Playwright.

**Spec:** [2026-12-25-test-series-design.md](../specs/2026-12-25-test-series-design.md)

## Global constraints

- Live records have no `kind` or `area`: filter with `$ne: "test_series"` and `$ne: "series"`, never `"course"`.
- A series never gives live classes, recordings or study material. The server refuses it, not only the form.
- Prices are never shown on the website.
- Existing `/admin/tests/<id>` and `/teacher/tests/<id>` links keep working.

## Tasks

### 1. Data and access rules
- Modify `lib/db/models/course.ts` (`kind`, `includedIn`), `lib/db/models/test.ts` (`area`).
- Create `lib/admin/catalog/series-batches.ts`: `seriesBatchIds()`, `courseBatchIds(ids)`, `assertCourseBatches(ids)`.
- Create `lib/exams/access.ts`: `testBatchIds(studentId, now)`, `enrolmentsForTestBatches(batchIds)`, `studentIdsForTestBatches(batchIds, now)`.
- Use them in `exams/attempts.ts`, `exams/views.ts`, `exams/notify.ts`, `calendar/items.ts`, `dashboard/announcements.ts`, `reports/batch.ts`.
- Test: `tests/integration/test-series-access.test.ts`. A series student takes series tests and is refused course tests; a course student gets the included series and loses it when the course is suspended or ends; one series does not open the other; the new-test email reaches both groups once.

### 2. Managing series
- Create `lib/admin/catalog/test-series.ts`: `testSeriesSchema`, `listTestSeriesAdmin`, `getTestSeriesAdmin`, `createTestSeries`, `updateTestSeries`, `deleteTestSeries`, `listTestSeriesForStaff`.
- Leave series out of `listCoursesAdmin`, `teacherCourses`, `listCourses`, `getCourse` and the old online checkout.
- Test: `tests/integration/admin-test-series.test.ts`. Create makes one batch; delete is refused with students, payments or tests.

### 3. No course content in a series
- `assertCourseBatches` in class, class request, lecture and material saves; their pickers leave series out.
- Test: in `admin-test-series.test.ts`, each save is refused.

### 4. Giving access
- `accessOptions()` returns `kind` and `includedIn`; `CourseAccessField` shows Courses and Test series, each with its own "All" button.
- Test: grant and payment covering a course and a series.

### 5. Two places for tests
- `lib/exams/area.ts`: `testBase(role, area)` and labels. The builder checks that chosen batches match the test's area. Duplicating can cross to the other side with no batches chosen.
- Pages: `/admin/test-series`, `/admin/test-series/new`, `/admin/test-series/[id]`, `/{admin,teacher}/test-series/tests/...`, `/teacher/test-series`. Menu: "Test series" and "Chapter tests".
- Test: builder tests for area rules; `tests/e2e/test-series.spec.ts` for the whole admin flow on phone and desktop.

### 6. Checks
- Type check, lint, all Vitest tests, production build, and the exams, reports, payments, calendar and admin browser tests.
