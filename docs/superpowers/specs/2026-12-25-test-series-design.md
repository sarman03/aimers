# Test series as a separate product: design

**Date:** 25 December 2026
**Status:** approved, with test series and chapter tests kept separate for staff

## Goal

A student can buy a course or only a test series. Both use today's flow: press Enrol, pay on WhatsApp, an admin gives access. A course includes its test series. A test series gives tests only.

## Decisions

| Topic | Decision |
|---|---|
| Model | A test series is its own product, not a "tests only" setting on course access |
| What a series gives | Its tests, results and analysis, and its schedule. No live classes, recordings or study material |
| What a course gives | Everything it gives now, plus every test series marked as included in it |
| "Join one course, get all courses" | Works as now: the admin unlocks all courses. Each course brings its own series, so the student gets both |
| Buying one series | Unlocks only that series |
| Fee | Shared on WhatsApp, never shown on the site |
| Schedule image | On the student's dashboard, and also on the website while "Also show on website" is on (on by default) |

## 1. Data

A test series is a `Course` record with a new field, so enrolments, payments, receipts, requests, expiry emails and teacher assignments keep working unchanged.

New fields on `Course`:
- `kind`: `"course"` (default) or `"test_series"`.
- `includedIn`: for a series, the courses that include it.
- `schedule`: for a series, `{ images: string[] (at most 4), isPublic: boolean, updatedAt, updatedBy }`.

Existing live records have no `kind`, and lean reads do not add defaults. Course queries therefore use `kind: { $ne: "test_series" }`, never `kind: "course"`. No data migration is needed.

Each series has exactly one batch, created with it and called "Test series". Staff never manage that batch directly. It exists because tests, enrolments and teacher assignments all point to batches.

## 2. Who can take a test

New file `lib/exams/access.ts`, the only place that decides this:
- `testBatchIds(studentId, now)`: the student's active batches, plus the batch of every series included in a course they have active access to.
- `studentIdsForTestBatches(batchIds, now)`: the reverse, used for emails and reports.

Inclusion is worked out when it is needed and never copied to the student. If course access ends or is suspended, the included series ends with it. If a series is added to a course later, current students get it at once.

These places change to use it:
- starting a test (`eligibility`)
- the student Tests page
- tests in the student calendar
- the "new test" email
- announcements sent to a series
- batch reports and test results, so course students appear in a series' report

Classes, recordings and study material keep using `activeBatchIds`, which does not change. They also refuse a series batch when staff save, and their batch pickers do not list one. So a series student cannot receive paid course content, even by mistake.

A student who upgrades from a series to a course keeps their attempts and results, because those belong to the student and the test.

## 3. Website

**Test Series page (`/test-series`)**: today it explains the tests but has nothing to buy. New order:
1. Title and short introduction.
2. **Choose your test series**: one card per published series, with its exam, what is included, number of tests ready, access length, and **Enrol** and **View details** buttons.
3. "Want classes too?": a short comparison of course and test series, with a link to Courses.
4. The current sections: kinds of tests, how it works, free sample tests. Step 1 changes from "Enrol in a course" to "Choose a test series or a course".

If no series is published, the cards are replaced by a line saying the series opens soon, with a WhatsApp button.

**Series page (`/test-series/[slug]`)**: description, what is included, the schedule if public, the published tests grouped by type (title, questions, minutes, and the opening date if set), and Enrol. Tests are shown locked; free ones link to the test. Questions are never sent to this page. A series address opened under `/courses` redirects here.

**Elsewhere**
- Course pages list the included series.
- Exam pages show that exam's series below its courses.
- Course lists show courses only.
- The course choice at sign-up also offers series, and starts on the one the visitor chose.

## 4. Enrolling

Enrol opens the same `/student/enrol/[slug]` page. For a series, the page and WhatsApp message say "test series", and no batch or start date is shown. If the student already has the series through a course, the page says so and links to Tests instead. Requests appear in the admin's Enrolments list with a "Test series" label.

## 5. Admin

- **Test series** gets its own page in the menu, next to Courses: add, edit, hide, and set title, exam, description, highlights, included in which courses, access length in days, fee (seen only by admins), order and schedule.
- **Giving access**, on the student page and when recording a payment, shows two groups: **Courses** with an "All courses" button and **Test series** with an "All test series" button. The admin can mix them freely.
- Next to a series, the form says which courses already include it, so nobody ticks it twice by mistake.
- A series with students, payments or tests cannot be deleted, only hidden.

## 6. Making tests: two separate places

Admins and teachers get two menu items instead of one "Tests", so a test can't end up in the wrong place:

| Menu item | What it holds | Who gets the tests |
|---|---|---|
| **Test series** | The series and their tests | Series students, and students of every course that includes the series |
| **Chapter tests** | Chapter, topic and practice tests for a course batch | Students of the chosen batches only |

- A test belongs to one side only. New field on `Test`: `area`, either `"course"` (default) or `"series"`. Existing tests have no value and count as course tests, so queries use `area: { $ne: "series" }`.
- **New test** is pressed inside one of the two places, which sets the side. The form then offers only series, or only course batches. The server refuses a mix.
- Each place has its own list, title, short explanation and empty message. A coloured label, "Test series" or "Chapter test", is shown on the test's own page, in the calendar and in reports.
- Duplicating a test can copy it to the other side; staff then choose who it is for.
- Admins assign teachers to a series on the existing teacher page. Teachers see only the series they are assigned to.
- Test types stay as they are; "Mock test" is renamed "Full-length test" wherever it is shown.
- Students see the same two headings on their Tests page.

## 7. Schedule image

- Admins, and teachers assigned to the series, can upload, replace or remove it: at most 4 images, for schedules with several pages.
- Images are kept up to 2400 pixels on the long side, so table text stays readable.
- Students tap to open it full size, and can download it. "Updated on" shows the last change.
- Each image has a text description for screen readers, naming the series and page.
- Image addresses are not guessable. When "Also show on website" is off, the image appears only on the dashboard of students who have the series.
- Tests with an opening date already appear in the student calendar. The upload form reminds staff to keep the dates the same.

## 8. Student dashboard

- **My courses** shows courses and test series under separate headings. An included series is shown as "Included in <course>".
- A series page shows its schedule, its tests and the access end date, with no links to classes, recordings or study material.
- **Tests** separates Test series from Chapter tests, each with Available now, Upcoming, and Completed and past. A filter by type is added: chapter, subject, full-length, previous-year and other.

## 8a. Test from an Excel file

- **Upload from Excel** stands beside New series test, for admins and for teachers of a series. One Excel or CSV file makes one test, as a draft.
- The template has every test field and every question field as a column, two example rows, choices to pick from, and a second sheet that explains each column.
- Test columns are filled in the first question's row. A different value further down is refused. A blank section means the same as the row above, and marks belong to the section.
- The file is checked first and the whole test is shown, with dates written out. Any problem is listed with its row number and blocks the test; nothing is saved until **Create draft test**.
- Questions go through the same rules as a question import and are added to the question bank. Teachers can use only their own series and subjects.
- Limits: 300 questions, 10 sections, 2 MB.

## 9. Text changes

- FAQ: a new "Can I buy only the test series?", and "If I join one course, do I get the others?" also mentions test series.
- Refund policy: needs a rule for test series from Armaan. The current 7 days count from the first class.

## 10. Testing

- **Access, tested first:** a series student can take series tests, and is refused course-only tests, classes, recordings and study material. A course student gets the included series and loses it when the course ends or is suspended. Buying one series does not open the other.
- **Admin:** each "All" button, mixed choices, a payment covering a course and a series, and the refusals in sections 2 and 5.
- **Teacher:** cannot change the schedule of a series they are not assigned to.
- **Browser, phone and desktop:** choose a series, register, open Enrol, get access as admin, take a test, and see the schedule.
- All existing tests keep passing.

## 11. Order of work

1. Data, access rules, admin pages, giving access, and the separate Test series and Chapter tests places for staff.
2. Test Series page, series page and enrolling.
3. Schedule image.
4. Dashboard grouping, Tests filter and text changes.

Each part can go live alone. Series stay hidden until an admin publishes them, so nothing can be bought early.

## Not included

- Showing prices or paying online.
- All-India rank or percentile.
- Building a schedule from test dates.
- Discount codes.

## Before publishing a series

- Armaan's team shares the fee on WhatsApp. Access granted without an end date is for life. A recorded payment uses the access length, 365 days unless an admin changes it.
- Admins and teachers decide the number of tests. On 25 December the live site has one published free test and two drafts.
- Still needed from Armaan: the refund rule for test series.
