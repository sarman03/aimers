# Calendar for classes and tests: design spec

**Status:** direction approved by the client on 2026-12-24 (own calendar, no library; changes made from a side panel). This written version was approved the same day, and is built.

## Goal
Admins, teachers and students see their live classes and tests by day, week or month. Admins can filter by teacher and manage classes from the same screen.

**Not in this version:** repeating classes (next), drag to reschedule, Google Calendar sync, recorded lectures, holidays.

## Pages
One shared calendar at `/admin/calendar`, `/teacher/calendar` and `/student/calendar`, with a "Calendar" item beside Classes in each sidebar. The existing class and test pages stay as they are.

The address holds the whole state, so views can be bookmarked and the Back button works:
`?view=day|week|month&date=YYYY-MM-DD&item=class:<id>|test:<id>`, plus the filters. Unknown or invalid values fall back to the defaults. With no `view`, phones open on Day (read from the request's user agent) and other devices on Week. With no `date`, today.

All times are India time. Weeks start on Monday.

## Who sees what
| | Classes | Tests |
|---|---|---|
| Admin | All, including pending, declined and cancelled | All, including drafts and closed |
| Teacher | Same rule as today's class list: taught by them, or for their batches | Same rule as today's test list: created by them, or for their batches |
| Student | Approved, for batches with an active enrolment; cancelled ones stay visible, crossed out | Same rule as today's test list: published for their batches, free, or already taken |

The server applies these rules in the query. Filters only narrow the result and never widen it. Meeting links are never sent to the calendar; Join uses the existing checked route.

## Filters
- **Admin:** teacher (including "No teacher set"), course, batch, subject, classes/tests, status (all, waiting for approval, scheduled, cancelled).
- **Teacher:** batch, classes/tests, "Only classes I teach".
- **Student:** classes/tests.

Declined classes appear only when the admin picks "All" or for the teacher who asked. For the teacher filter, a test belongs to the teacher whose login created it, because tests don't store a teacher. The subject filter matches tests through the subjects of their questions.

## Views
- **Day:** hours down the side, 8:00 to 21:00, stretched when something falls outside. Admins get one column per teacher plus "No teacher", scrolling sideways when needed; a teacher filter leaves one column. Others get a single column.
- **Week:** seven columns with the same hours. Overlapping classes sit side by side. Below 768px it is a list grouped by day.
- **Month:** six weeks at most, up to three items a day, then "+N more", which opens that day. On phones, days show dots and tapping one opens Day.
- **Tests:** a strip above the hours. A test with an opening and closing time is a bar across its days; with only one of them, it shows on that day as "Opens" or "Closes". Tests with neither go in an "Open any time" list under the calendar.

A line marks the current time. Each subject has a steady colour from a fixed palette, and its name is always written, so colour is never the only signal. Pending has a dashed border, cancelled is crossed out, live has a "Live" chip.

## Side panel
Clicking an item opens a panel (full screen on phones) with its details. Buttons by role:

- **Admin, class:** approve or decline when pending; reschedule; cancel; edit; attendance.
- **Admin, test:** open the test, results. Dates are changed on the test's page.
- **Teacher, class they asked for:** change the time, cancel or withdraw. Any class they can see: join, attendance.
- **Teacher, test:** open the test, results.
- **Student, class:** Join (from 15 minutes before), recording when there is one. **Test:** open, or see the result.

These reuse today's forms and actions, so clash checks, emails, permissions and the audit log do not change. Cancel, approve and decline currently redirect to the class page; they gain an optional return address, accepted only when it is that role's own calendar.

## Scheduling from the calendar
Admins and teachers click a free slot in Day or Week, or "Schedule class". This opens the existing form with the date and time filled in, and the teacher too when an admin clicks a teacher's column. Slots snap to 30 minutes. Past slots are not clickable. A teacher's class still waits for approval.

## Structure
- `lib/calendar/range.ts`: pure date maths in India time (range for a view, previous/next, reading the address).
- `lib/calendar/layout.ts`: pure layout (overlap columns, test bars, month overflow).
- `lib/calendar/items.ts`: `calendarItems(user, range, filters)`, the only place that queries. Returns one `CalendarItem` shape for classes and tests.
- `components/features/calendar/`: toolbar, filters, day, week, month, item and panel. Pages are thin and pass the role in.

Views render on the server. Client code is limited to the panel, the filter form and the current-time line. Queries are bounded by the visible dates (at most 42 days) and use the existing indexes; "Open any time" lists at most 20 tests.

## Accessibility and errors
Items are links with a full spoken label (title, subject, time, status). The panel is a dialog that traps focus and closes with Escape. Every empty view says so and offers the next step. An item that was deleted or isn't theirs shows "This is no longer available" and the calendar still works.

## Testing
- **Unit:** ranges across month, year and midnight India time; overlaps; test bars; address parsing.
- **Integration:** each role's visibility, including another batch, an expired enrolment, pending and draft items; each filter; no meeting link in the output.
- **Browser:** admin filters by teacher, schedules from a slot, reschedules and cancels from the panel; teacher requests from a slot; student sees and opens items; phone layouts.
