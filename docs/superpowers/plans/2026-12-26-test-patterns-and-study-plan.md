# Test patterns, PPMET Option E and study plan

> **For agentic workers:** use superpowers:executing-plans to work through this task by task. Steps use checkboxes. Read the guides in `node_modules/next/dist/docs/` before writing route or action code.

**Goal:** Staff can make PAU CET & BSET and PPMET full tests from ready patterns, and keep a dated study plan that students see before a test's time or questions are ready.

**Architecture:** Option E is added by the test itself, never stored in the question bank. A pattern is a constant that fills in a new test's sections. The study plan is a new collection of dated items without times; a planned test disappears from students' view when the real test made from it is published.

**Tech stack:** Next.js 16.5.2, Mongoose, Zod, Vitest (in-memory MongoDB), Playwright.

**Source:** Armaan's message, four Class XI posters and the combined test calendar PDF, plus the answers of 26 December 2026 below.

## Decisions

| Topic | Decision |
|---|---|
| PPMET marks | 1 per question, nothing lost for a wrong answer |
| PPMET blank question | Each section has a setting, "Marks lost if left blank". The PPMET pattern starts at 0. Armaan's message asks for a deduction without giving the amount; when he gives it, change the pattern's number and nothing else |
| Time runs out | Questions still blank are treated the same as blanks in a submitted test |
| Schedule on screen | On the course details page, not a page of its own. Built from the plan's data, not from the poster images. Uploading a picture stays possible |
| Full-test dates | Not announced. Patterns are ready; nobody has to pick a date |
| Test timings | Set when the test is made. The plan holds dates only |
| Sundays | Allowed for tests and classes |
| Test series student | Tests and planned tests only |
| Course student | Tests, live classes, recorded lectures and the whole plan |
| Who changes the plan | Admins: everything. Teachers: their own subjects, in batches and series they are assigned to |

**Where scheduled tests are made:** in **Test series**, not Chapter tests. A series test reaches series students and students of every course that includes the series. A chapter test reaches course batches only. Excel upload already works in Test series, so none is added to Chapter tests.

**PAU Biology or Maths:** two separate tests, one per pattern. No choice inside a test.

## Global constraints

- Live tests have no `skipOption` and their sections no `targetQuestions` or `blankMarks`: treat missing as `false`, `null` and `0`. No migration.
- Days are `"YYYY-MM-DD"` strings in India time.
- A plan item for classes, PYQs or revision can never belong to a test series. The server refuses it, not only the form.
- Negative marks, duration and marks stay editable on every test.
- Existing tests, attempts and results must not change.

---

## Part 1: Option E

### Task 1. Marking and the exam screen

**Files**
- Create `lib/exams/skip.ts`
- Modify `lib/db/models/test.ts`, `lib/exams/{evaluate,attempts,views,schema,builder,upload,upload-fields,upload-template}.ts`
- Modify `components/exams/{test-details-form,test-upload-flow,result-parts}.tsx`, `app/student/tests/[id]/page.tsx`
- Test `tests/unit/evaluate.test.ts`, `tests/integration/{exams-attempts,exams-builder,test-upload}.test.ts`

**Produces**

```ts
// lib/exams/skip.ts
/** The "I don't know" choice a test adds after options A to D. Bank option ids are 8 hex characters, so this can't be one. */
export const SKIP_ID = "skip";
export const SKIP_TEXT = "I don't know / skip";
/** With skip on, every question has exactly this many options of its own, so skip is always E. */
export const SKIP_NEEDS_OPTIONS = 4;
```

`Test.skipOption: { type: Boolean, default: false }`, and `skipOption: checkbox` in `testDetailsSchema`.

`blankMarks: { type: Number, default: 0 }` on a test's section, `blankMarks: quarter("Marks lost if left blank", 0)` in `sectionSchema` (a missing value reads as 0), and `blankMarks?: number` on `EvalSection`.

- [ ] **Write failing unit tests** in `evaluate.test.ts`:

```ts
it("scores the skip option as unanswered, even with negative marks, and remembers it was chosen", () => {
  const r = evaluate(sections, [{ questionKey: "q1", selectedOptionId: "skip" }], { startedAt: start, submittedAt: at(1) });
  expect(r).toMatchObject({ correct: 0, incorrect: 0, unanswered: 6, score: 0 });
  expect(r.questions[0]).toEqual({ key: "q1", selectedOptionId: "skip", status: "unanswered", marks: 0 });
});
```


```ts
it("takes marks for a blank question but not for the skip option", () => {
  const s = [{ key: "s", name: "S", marksPerQuestion: 1, negativeMarks: 0, blankMarks: 0.25, questions: [q("a1", "a"), q("a2", "a"), q("a3", "a")] }];
  const r = evaluate(s, [{ questionKey: "a1", selectedOptionId: "a" }, { questionKey: "a2", selectedOptionId: "skip" }], { startedAt: start, submittedAt: at(1) });
  expect(r).toMatchObject({ correct: 1, incorrect: 0, unanswered: 2, score: 0.75 });
  expect(r.questions.map((x) => x.marks)).toEqual([1, 0, -0.25]);
});
```

- [ ] **Run** `npx vitest run tests/unit/evaluate.test.ts`. Expect both new tests to fail.
- [ ] **Implement** in `evaluate`: `selectedOptionId: valid || sel === SKIP_ID ? sel : null`. A question that is unanswered and not skipped gets `-blankMarks`, written so that 0 stays `0` and not `-0`.
- [ ] **Starting an attempt:** after shuffling a question's options in `startAttempt`, append `SKIP_ID` when `test.skipOption`. It is therefore always last, and `saveAnswer` accepts it because it is in the attempt's order. On a test without skip, `saveAnswer` still refuses it.
- [ ] **Views:** in `examPayload` and `resultView`, add `{ id: SKIP_ID, text: SKIP_TEXT, image: null }` to a question's `byId` map when `test.skipOption`. In the result it is never `correct`.
- [ ] **Publishing:** with skip on, `publishTest` refuses any question without exactly 4 options: `Question 12 in "Physics" has 5 options. This test adds option E itself, so each question needs exactly 4.`
- [ ] **Changing it:** `updateTestDetails` allows `skipOption` to change only in a draft. `duplicateTest`, `detailsDoc` and `getTestForStaff().form` carry it.
- [ ] **Form:** checkbox "Add option E: I don't know / skip", with the hint "Added to every question. It scores 0 and is never counted as wrong. Questions need exactly 4 options."
- [ ] **Student pages:** the test's intro says "Option E means I don't know and scores 0." It then says either "Unanswered questions score 0" or "You lose 0.25 for each question left blank", from the section. A review shows "Skipped" instead of "Not answered" when E was chosen.
- [ ] **Blank marks:** the section form, exam screen, builder, duplicate, upload preview and Excel (`blank_marks`, one value per section) all carry it. When it is above 0, the submit box warns: "12 questions are blank. You lose marks for these. Choose E if you don't know."
- [ ] **Excel:** new column `skip_option` (yes or no, blank means no). A file with it on and a filled `option_e` is a problem with its row number, not a silent change.
- [ ] **Integration tests:** E is last with option shuffling on; choosing it scores 0; blanks lose the section's blank marks, the same for a submitted and a timed-out attempt, and nothing when it is 0; a 5-option question blocks publishing; an ordinary test refuses `"skip"`; accuracy in reports ignores skipped questions.
- [ ] **Run** `npx vitest run` and `npm run typecheck`, then commit `feat(tests): option E for PPMET tests`.

---

## Part 2: Ready patterns

### Task 2. Full tests from a pattern

**Files**
- Create `lib/exams/patterns.ts`, `tests/unit/patterns.test.ts`
- Modify `lib/db/models/test.ts` (section `targetQuestions: { type: Number, default: null }`), `lib/exams/{builder,form-action,upload-form,upload-template}.ts`
- Modify `components/exams/{staff-pages,staff-tests,test-details-form,test-upload-flow}.tsx`
- Modify `app/{admin,teacher}/test-series/tests/new/page.tsx` and `app/{admin,teacher}/test-series/tests/upload/page.tsx` to pass `searchParams`
- Test `tests/integration/exams-builder.test.ts`, `tests/integration/test-upload.test.ts`

**Produces**

```ts
// lib/exams/patterns.ts
export type TestPattern = {
  label: string; durationMin: number; skipOption: boolean;
  sections: { name: string; questions: number; marksPerQuestion: number; negativeMarks: number; blankMarks: number }[];
};
const s = (name: string, questions: number, marksPerQuestion = 1, negativeMarks = 0) => ({ name, questions, marksPerQuestion, negativeMarks, blankMarks: 0 }); // PPMET: put Armaan's number in its sections
export const PATTERNS = {
  "pau-biology": { label: "PAU CET & BSET with Biology", durationMin: 180, skipOption: false, sections: [s("Physics", 66, 1, 0.25), s("Chemistry", 66, 1, 0.25), s("Biology", 68, 1, 0.25)] },
  "pau-maths": { label: "PAU CET & BSET with Mathematics", durationMin: 180, skipOption: false, sections: [s("Physics", 66, 1, 0.25), s("Chemistry", 66, 1, 0.25), s("Mathematics", 34, 2, 0.5)] },
  ppmet: { label: "PPMET", durationMin: 120, skipOption: true, sections: ["Physics", "Chemistry", "Biology", "English", "Nursing Aptitude"].map((n) => s(n, 20)) },
} satisfies Record<string, TestPattern>;
export type PatternKey = keyof typeof PATTERNS;
export const isPattern = (v: unknown): v is PatternKey => typeof v === "string" && Object.hasOwn(PATTERNS, v);
```

- [ ] **Write failing unit tests:** both PAU patterns total 200 marks in 180 minutes, with 200 and 166 questions; PPMET totals 100 questions and 100 marks in 120 minutes, with skip on.
- [ ] **Implement** the constants.
- [ ] **New series test page:** three pattern links above the form, plus "Start blank". A link opens `new?pattern=ppmet`, which fills in the type (Full-length test), duration and skip option. All stay editable. A hidden `pattern` field makes `saveTestForm` pass the pattern's sections to `createTest`; an unknown value is ignored.
- [ ] **Test page:** a section with a target shows "14 of 20 questions". `duplicateTest` keeps targets. Publishing with a different count is allowed, but the confirmation names each section that is short or over, such as "Physics has 64 of 66 questions."
- [ ] **Excel:** the upload page offers one template per pattern (`template?pattern=ppmet`). It has one row per question, with section, marks, negative marks, duration and skip option filled in. The subject is filled in when a subject has the section's name. Rows left without a question fail the existing check, so a short paper is caught.
- [ ] **Integration tests:** creating from each pattern gives the right sections; a filled PPMET template makes a 100-question draft; one missing question is reported by row.
- [ ] **Run** all Vitest tests and the type check, then commit `feat(tests): PAU and PPMET patterns`.

A full test covers several subjects, and teachers can use only their own. An admin makes these tests, or the teacher needs every subject assigned.

---

## Part 3: Study plan

### Task 3. Data and rules

**Files**
- Create `lib/db/models/plan-item.ts` (export it from `index.ts`), `lib/plan/{schema,plan,student}.ts`
- Test `tests/integration/study-plan.test.ts`

**Produces**

```ts
// lib/db/models/plan-item.ts
export const PLAN_KINDS = ["classes", "pyq", "test", "revision"] as const;
// fields: kind, unit (the chapter or chapters it belongs to, such as "Plant Kingdom & Animal Kingdom"), title, syllabus, subject (ref Subject), fromDay, toDay ("YYYY-MM-DD"), batches (ref Batch),
//         test (ref Test, default null; only for kind "test"), createdBy, updatedBy; timestamps
// indexes: { batches: 1, fromDay: 1 }, { test: 1 }

// lib/plan/plan.ts
export function planBatchOptions(actor: Actor): Promise<{ courses: Option[]; series: Option[] }>;
export function listPlan(actor: Actor, f: { subject?: string; batch?: string; month?: string }): Promise<PlanRow[]>;
export function savePlanItem(actor: Actor, input: PlanItemInput, id?: string): Promise<string>;
export function deletePlanItem(actor: Actor, id: string): Promise<void>;
export function linkPlanToTest(actor: Actor, planId: string, testId: string): Promise<void>;
// lib/plan/student.ts
export function studentPlan(studentId: string, range: { from: string; to: string }, now?: Date): Promise<PlanRow[]>;
```

- [ ] **Write failing tests, access first:**
  - a series student gets planned tests of that series and nothing else;
  - a course student gets the course's classes, PYQ days and revision, and planned tests of the included series;
  - both lose them when access ends or is suspended;
  - a teacher can change any item of a subject they teach in a batch they are assigned to, including one an admin made, and is refused other subjects and batches;
  - `classes`, `pyq` and `revision` items refuse a series batch;
  - an item whose test is published is hidden from students, and comes back if the test returns to draft or is deleted.
- [ ] **Implement.** `studentPlan` uses `testBatchIds` for kind `test` and `activeBatchIds` for the rest. A plan item has to end on or after its first day and last at most 31 days. For a teacher, every batch on the item must be theirs. Write each change to the audit log.
- [ ] **Run** the tests, then commit `feat(plan): study plan data and access`.

### Task 4. Staff page and file upload

**Files**
- Create `components/plan/{plan-pages,plan-form,plan-upload}.tsx`, `lib/plan/{form-action,import}.ts`
- Create `app/{admin,teacher}/study-plan/{page,new/page,[id]/page,upload/page}.tsx`, `actions.ts` and `upload/template/route.ts` in each
- Modify `components/admin/admin-nav.tsx`, `components/dashboard/teacher-nav.tsx` ("Study plan", after Calendar)
- Test `tests/integration/study-plan-import.test.ts`

- [ ] **List:** by month, with subject and batch filters. Each day with several tests shows "3 tests this day", as a note only. Sundays are never blocked.
- [ ] **Form:** kind, subject, unit, title, syllabus, first and last day, and who it is for. The kind decides whether batches or series are offered: tests offer both, everything else offers course batches only.
- [ ] **Upload:** columns `kind, subject, unit, title, syllabus, from, to, for`, read with `parseQuestionFile(name, bytes, { required: ["kind", "subject", "title", "from", "for"] })`. `for` holds batch or series names separated by `;`. Blank `to` means one day. Show the checked rows, then save all or none.
- [ ] **Integration tests:** a valid file, a wrong subject, a reversed date range, a series on a class row, a teacher uploading another subject, and nothing saved when one row is wrong.
- [ ] **Run** the tests, then commit `feat(plan): staff study plan and upload`.

### Task 5. From planned test to real test

**Files**
- Modify `components/exams/staff-pages.tsx`, `lib/exams/{form-action,upload-form,upload}.ts`, `components/exams/{test-details-form,test-upload-flow}.tsx`
- Test in `study-plan.test.ts` and `test-upload.test.ts`

- [ ] A planned test has **Make test** and **Upload from Excel** buttons. They open the Test series pages with `?plan=<id>`, which fills in the title, series and type, and shows the planned date and syllabus. If the item is for course batches only, Make test opens Chapter tests and the Excel button is left out.
- [ ] Staff set the opening and closing time there. The planned date fills in the day; the time is theirs to choose.
- [ ] Creating the test calls `linkPlanToTest`. For Excel, the plan id is kept with the checked file, so the link is made when the draft is created.
- [ ] Linking is refused if the item already has a test. Deleting the test clears the link.
- [ ] The Chapter tests page says: "Students who bought only a test series don't get these. Put scheduled tests in Test series."
- [ ] **Run** the tests, then commit `feat(plan): make a test from the plan`.

### Task 6. What students and visitors see

**Files**
- Modify `lib/calendar/items.ts` (`CalendarData.plan: PlanRow[]`, item reference `plan:<id>`), `components/features/calendar/{calendar,month-view,item,item-panel}.tsx`
- Modify `lib/content/schedule.ts`, `components/features/schedule/public-schedule.tsx`, `lib/content/cache-tags.ts` users in the plan actions (`updateTag(CACHE_TAGS.schedule)`)
- Modify `app/student/test-series/[id]/page.tsx`, `app/student/courses/[id]/page.tsx`
- Test `tests/unit/{calendar,public-schedule}.test.ts`, `tests/integration/{calendar,public-schedule}.test.ts`, `tests/e2e/study-plan.spec.ts`

- [ ] **Calendar:** plan items are all-day bars above the timetable, in month, week and day views, for every role. The panel shows the syllabus and "Time to be announced" for a test, with an Edit link for staff who may change it.
- [ ] **Schedule view** (`components/plan/schedule-view.tsx`): a section of the course details page (`/courses/[slug]`), in place of today's schedule list, and of `/test-series/[slug]` with tests only. The dashboard's course and series pages reuse it. Students and visitors get no separate schedule page or menu item. It replaces the posters:
  - **This week** first: today and the next six days, with today marked.
  - **By subject:** one tab per subject. Each unit is a card with its steps in date order: Classes, PYQs, Test. Finished steps are ticked, and the current one is highlighted.
  - **All tests:** one list by date with subject and syllabus. Days with several tests are grouped under one date.
  - One column on phones, with no sideways scrolling. Colours come from the calendar's subject colours, and every step also has a text label.
  - Series students see the same view with tests only.
- [ ] **Website:** the public schedule of a course or series includes its plan while the schedule is public. An entry without a time shows "Time soon" for tests and no time for the rest. Entries spanning days show "to 15 January".
- [ ] **Browser test, phone and desktop:** an admin adds a planned test; a series student sees it but no classes; a course student sees both; a teacher moves the date; the test is made and published; the planned entry gives way to the real test.
- [ ] **Run** everything: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, and the exams, test-series, calendar, public-schedule and study-plan browser tests. Commit `feat(plan): study plan for students and the website`.

### Task 7. Put in the current schedule

- [ ] Write `docs/schedules/fateh-2027-class-xi.csv` from the posters and the PDF: 49 tests, and the classes, PYQ days and revision days of all four subjects. Check the counts: Maths 17, Biology 13, Physics 11, Chemistry 8.
- [ ] Biology comes from its poster: 19 chapters of classes and 11 PYQ days. 27 March is two items, a doubt session and Mock Test 1.
- [ ] Planned tests are for the test series, and classes for the course batches. Maths goes to PAU CET & BSET only; the other three go to PAU CET & BSET and PPMET.
- [ ] An admin uploads the file on the live site after checking the preview.

## Before it is used on the live site

- Each course's test series exists, is published and has that course ticked under "included in".
- Teachers are assigned to the series as well as the course batches, with their subjects.
- Subjects English, Nursing and Aptitude exist, so PPMET questions can be sorted.

## Not included

- Choosing Biology or Maths inside one test.
- Creating live classes from the plan. Classes with a Meet link are still scheduled under Classes.
- Dates for full tests, Class XII, English and Nursing Aptitude. Staff add them when they are decided.

## Still needed from Armaan

- How many marks a blank PPMET question loses. The site can go live without it.
