# Dashboard redesign (student, teacher, admin)

**Goal:** bring the three dashboards onto the brand design used by the public site, and fix the admin navigation that no longer fits on one row (17 links).

**Spec:** docs/superpowers/specs/2026-12-17-public-redesign-design.md (tokens, type, radius). Dashboards are work tools, so they stay calmer than the public site: no scroll reveals and no answer-sheet grid.

## Global constraints
- Behaviour, data and copy that tests rely on stay the same: the h1 "Welcome, <first name>" on each home page, the "Sign out" button visible on every screen size, and one navigation landmark per area named "Admin", "Teacher" or "Student" containing the same link labels.
- No all-caps labels (table headings, area badge, "Open →" captions).
- Print styles keep working (receipts and reports print without chrome).
- Nothing scrolls sideways at 360px; focus is visible; reduced motion respected.

## Tasks
1. **Shell.** `DashboardShell` (server) hands nav data and the user menu to a new client `DashboardFrame`:
   - Desktop (lg+): a fixed dark sidebar with the light logo, "<Area> dashboard", the nav with icons (admin grouped: People, Teaching, Catalogue, Website, Money), and "View website" at the bottom.
   - Phones: the same `<nav>` element becomes a slide-in drawer opened from a menu button in the top bar. Escape and the backdrop close it, and so does choosing a link. When it is closed it is `invisible`, so it isn't focusable.
   - A white sticky top bar with the user's initials, name and "Sign out".
   - Icons are passed as names (strings) because components can't cross the server/client boundary.
   - The dashboard uses the brand fonts (`.theme-app`, same as `.theme-public`) on a mist background.
2. **Shared parts.**
   - `PageHeader`: display font and larger titles.
   - `Table`: sentence-case column headings, 20px radius, row hover.
   - Form inputs: 12px radius with a visible focus ring.
   - The `primary` button uses the gold gradient.
   - `StatusPill`: sentence case.
3. **Home pages.** Each opens with a dark welcome panel (h1 unchanged) holding real figures:
   - Student: active courses, tests to do and the next class.
   - Teacher: batches, active students and upcoming classes.
   - Admin: revenue today and this month, active enrolments and published tests.
   - The "Open →" card grids that repeated the navigation are removed. Admin keeps a small "Needs attention" row (new enquiries and feedback), and students without a course get a clear "Explore courses" panel.
   - `ComingSoonGrid` stays only where it still adds something (the course page), restyled without all-caps captions.
4. **Verify.** Lint, tsc, `npm test`, full Playwright, build, and screenshots of each area on desktop and phone.
