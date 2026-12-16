# Live Classes, Dashboards, Announcements and Feedback (Step 5) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:**
- The admin can create teacher logins, assign them batches and subjects, and schedule, edit, reschedule and cancel Google Meet classes. Rescheduling or cancelling tells the affected students.
- Students see their timetable and join classes. The Meet link is checked on the server and never appears in the page.
- Students see announcements and send feedback. Teachers see their batches and schedule.

**Architecture:**
- New models: `TeacherAssignment`, `LiveClass` and `Feedback`; users gain an optional `faculty` link.
- Services follow the existing pattern (`lib/admin/...` with an `(input, actor)` signature, audited). Read models for dashboards live in `lib/classes/` and `lib/dashboard/`.
- **Join:** `GET /api/classes/[id]/join` checks the session, then:
  - students need an active enrolment in one of the class's batches
  - teachers need the class to be theirs (their faculty profile, or one of their assigned batches)
  - admins are always allowed

  It also checks the time window (15 minutes before the start until the end) and then **redirects** to the meeting URL. Pages only ever link to `/api/classes/<id>/join`.
- **Reschedule or cancel:** creates a batch-audience announcement and emails every student actively enrolled in those batches, one by one, best effort. The email queue and daily cap arrive in step 10; until then, volume is small.

**Tech Stack:** Next.js 16.5, Mongoose, Zod 4, Vitest + mongodb-memory-server, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-16-aimers-platform-design.md` §3 (roles and teacher scoping), §5.1 (teacherAssignments), §5.4 (liveClasses, announcements, feedback), §6.6, §6.7, §6.12, §6.13, §6.14, §11 step 5.

## Global Constraints

- **Meeting link:** it never reaches a student's page HTML. Only the join route reveals it, after the checks.
- **Join window:** from 15 minutes before `startAt` until `startAt + durationMin`. Cancelled classes can never be joined.
- **Duration:** 15–60 minutes, default 60 (the Google Meet free limit).
- **Time zone:** all times are entered and shown in India time (`istDateTime`, `toDateTimeInput`, `formatDateTime`).
- **Statuses:** `scheduled | rescheduled | cancelled | completed`. "Completed" is derived for display: the end has passed and the class wasn't cancelled.
- **Reschedule:** keeps the old time in `previousStartAt[]`.
- **Teacher scope:** a teacher sees a class when `class.teacher` is their faculty profile, or when the class shares a batch with one of their assignments.
- **Phase 1:** teachers cannot create classes (`teachersCanScheduleClasses` is off). Their schedule is read-only.
- **Accessibility and patterns:** contrast ≥ 4.5:1, 44px targets, the existing admin action pattern, and audit on every admin change.
- **Commits** end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

---

### Task 1: Teacher accounts and assignments

**Files:**
- Create: `lib/db/models/teacher-assignment.ts` (`teacher` user id, `batch`, `subjects[]`, unique `{teacher, batch}`)
- Create: `lib/admin/teachers/teachers.ts`, exporting:
  - `listTeachersAdmin()`, `getTeacherAdmin(id)`
  - `teacherSchema` (name, email, faculty optional) with `createTeacher` and `updateTeacher`, which links the faculty profile; one faculty profile per teacher
  - `assignmentSchema` (batchId, subjects[]) with `saveAssignment` (upsert) and `removeAssignment`
  - `setTeacherStatus`
- Create: `app/admin/teachers/{page,actions,new/page,[id]/page}.tsx` and `components/admin/teachers/{teacher-form,assignment-form}.tsx`
- Modify: admin nav and home (Teachers)
- Test: `tests/integration/admin-teachers.test.ts`

**Rules:**
- An email already used by a student is refused with "This email belongs to a student account". An email used by an admin is refused the same way. An existing teacher email is a duplicate.
- The subjects chosen in an assignment must belong to the batch's course (`course.subjects`), or be any subject when the course lists none.

- [ ] Write tests covering create, duplicate and student email, faculty link uniqueness, assignment upsert, subject validation, and remove.
- [ ] Implement, check in the browser, then commit: `feat(admin): teacher logins with batch and subject assignments`.

### Task 2: Live classes: model and admin screens

**Files:**
- Create: `lib/db/models/live-class.ts`, with these fields:
  - `title`, `batches[]`, `subject`, `chapter?`, `topic?`, `teacher` (faculty)
  - `startAt`, `durationMin`, `platform`, `meetingUrl`
  - `status`, `previousStartAt[]`, `notes`, `cancelReason`, `createdBy`
  - indexes `{batches, startAt}` and `{startAt}`
- Create: `lib/admin/classes/classes.ts`, exporting:
  - `classSchema`; `meetingUrl` is https only, and `google_meet` links must be on `meet.google.com`
  - `createClass`, `updateClass` (title, notes, link, teacher and subject edits that don't change the time)
  - `rescheduleClass(id, {startAt, durationMin, reason})`, which notifies students
  - `cancelClass(id, {reason})`, which notifies students
  - `listClassesAdmin({when: "upcoming" | "past", page})`, `getClassAdmin(id)`, `classFormOptions()` (batches, subjects, chapters, topics, faculty)
- Create: `lib/classes/notify.ts`, exporting `notifyClassChange(cls, kind, reason)`. It creates the announcement (audience batches, publishAt now, expiresAt at the new end time, or the original end for a cancel) and emails the active students. It returns the number of emails sent.
- Create: `app/admin/classes/{page,actions,new/page,[id]/page}.tsx` and `components/admin/classes/{class-form,reschedule-form,cancel-form}.tsx`
- Modify:
  - `lib/email/templates.ts`: add `classChangedEmail`
  - admin nav and home
  - announcement form labels ("dashboards" instead of "from step 5")
- Test: `tests/integration/admin-classes.test.ts`

- [ ] Write tests covering:
  - schema rules (Meet host, duration 15–60, at least one batch)
  - create and list upcoming or past
  - a reschedule keeps the previous time, creates an announcement and emails only the active students of those batches
  - cancel sets the status and notifies
  - a cancelled class can't be rescheduled
- [ ] Implement, check in the browser, then commit: `feat(admin): schedule live classes; reschedule and cancel notify students`.

### Task 3: Student timetable, join route, announcements and home

**Files:**
- Create: `lib/classes/access.ts`, exporting `joinWindow(cls, now)` (which returns `"early" | "open" | "ended" | "cancelled"`) and `canJoin(user, classId, now)`
- Create: `lib/classes/student.ts`, exporting `listStudentClasses(studentId, {when})` and `nextClassForStudent(studentId)`. Results never include `meetingUrl`.
- Create: `lib/dashboard/announcements.ts`, exporting `listStudentAnnouncements(studentId, limit?)`: `all_students` announcements, plus `batches` announcements for the student's active batches, plus public ones; live ones only, pinned first.
- Create: `app/api/classes/[id]/join/route.ts`
- Create: `app/student/classes/page.tsx` (Upcoming, Past and This week views), `app/student/announcements/page.tsx` and `components/features/classes/{class-card,join-button,week-view}.tsx`
- Modify:
  - student nav: Home, My courses, Classes, Announcements, Payments, Support
  - student home: next class with Join, the latest 3 announcements, links
- Test: `tests/integration/classes-student.test.ts`

**Behaviour:**
- **Join button:** it is a link to `/api/classes/<id>/join` that opens in a new tab. When the class isn't open yet, it shows "Opens at 9:45 am" and is disabled. The route answers:
  - **302 to the meeting URL:** allowed and inside the window
  - **303 to `/login`:** signed out
  - **403 page text:** not enrolled
  - **409 text:** outside the window or cancelled ("This class opens 15 minutes before it starts.")

- [ ] Write tests covering:
  - `joinWindow` boundaries
  - `canJoin`: enrolled is allowed; unenrolled, expired, suspended, a teacher of another batch and a cancelled class are refused
  - student lists never carry `meetingUrl`
  - the announcements scope for each audience
- [ ] Implement, check in the browser (join redirects to Meet), then commit: `feat(student): live class timetable, secure join, dashboard announcements`.

### Task 4: Teacher dashboard

**Files:**
- Create: `lib/classes/teacher.ts`, exporting `listTeacherClasses(user, {when})` (which includes `meetingUrl` for their classes) and `teacherOverview(userId)` (assignments with batch, course, subjects and active student count)
- Create: `app/teacher/classes/page.tsx` and `components/dashboard/teacher-nav.tsx`
- Modify: `app/teacher/layout.tsx` (nav), `app/teacher/page.tsx` (My batches, next classes, then the coming-soon cards)
- Test: add teacher scope cases to `tests/integration/classes-student.test.ts`

- [ ] Implement, test, check in the browser, then commit: `feat(teacher): dashboard with assigned batches and class schedule`.

### Task 5: Student feedback and support; admin feedback inbox

**Files:**
- Create: `lib/db/models/feedback.ts`: `student`, `course?`, `liveClass?`, `rating` 1–5, `comment` (max 1000), `status` (`new | reviewed`), `adminNote`
- Create: `lib/feedback/feedback.ts`, exporting `feedbackSchema` and `submitFeedback(user, input)`. It is limited to 5 per day per student, and course and class ids must belong to the student.
- Create: `lib/admin/content/feedback.ts`, exporting `listFeedbackAdmin({status, page})` and `updateFeedback`
- Create: `app/student/support/{page,actions}.tsx` (WhatsApp support link, Contact page link, feedback form with a star radio group, course select and recent-class select)
- Create: `app/admin/feedback/{page,actions}.tsx` and `components/admin/content/feedback-card.tsx`
- Modify: admin nav and home (Feedback count)
- Test: `tests/integration/feedback.test.ts`

- [ ] Write tests covering validation, ownership of the course and class, the daily limit, and admin status updates.
- [ ] Implement, check in the browser, then commit: `feat: student feedback and support page; admin feedback inbox`.

### Task 6: End-to-end tests, docs, final verification

- Add `tests/e2e/classes.spec.ts` (desktop):
  1. The admin creates a teacher and a class for a batch.
  2. An enrolled student (seeded with an offline enrolment in `e2e-server.ts`) sees the class, and its join link redirects to Meet once the window is open; the class is created starting in 5 minutes.
  3. The admin cancels the class; the student sees "Cancelled" and an announcement.
  4. The teacher sees the class on their dashboard.
- Update the README sections: Teachers, Live classes, Dashboards, Feedback.
- Run the full checks (lint, typecheck, `npm test`, Playwright, production build), then commit: `test(classes): end-to-end class scheduling and joining; document step 5`.
