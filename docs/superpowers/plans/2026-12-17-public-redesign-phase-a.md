# Public Redesign Phase A Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** New design system, header, footer, home page, and login/register for the public site, per the spec.

**Architecture:** Public-only theme scoped by `.theme-public` on the public layout (font and colour variables), so the dashboards are unchanged. Hero animation is CSS-only (it renders before hydration). Other motion uses the existing LazyMotion provider. Content comes from the existing site-content, catalog and people loaders; nothing new is stored.

**Tech Stack:** Next.js 16.5.2, Tailwind 4, motion/react (LazyMotion `m`), next/font/google (Bricolage Grotesque, Instrument Sans).

**Spec:** docs/superpowers/specs/2026-12-17-public-redesign-design.md

## Global Constraints
- Keep every e2e-visible heading and link name: h1 "Aim higher…", h2s "Courses & examinations", "Featured courses", "Why choose Aimers?", "About Aimers", "Admission enquiry"; links "Explore Courses", nav labels, "Login", "Register Now".
- No public results, ranks or invented numbers; only counts from the database.
- Reduced motion respected; no horizontal scroll at 360px; AA contrast.

### Task 1: Theme and primitives
Files: `app/layout.tsx` (font variables), `app/globals.css` (tokens, `.theme-public`, keyframes for bubbles, marquee and glow), `app/(public)/layout.tsx`, `components/ui/button.tsx` (add a `cta` variant), new `components/public-ui/{section,heading,marquee,count-up}.tsx`.

### Task 2: Header and footer
Files: `components/brand/header.tsx` (transparent over a dark top, frosted after scrolling, slide-in phone menu), `components/brand/footer.tsx`.

### Task 3: Home
Files: `components/features/home/*` (hero with answer sheet and photo frame, exam strip, exams tiles, courses, how it works, why list, about and counts, faculty, resources, FAQ preview, enquiry band), `components/features/public/course-card.tsx`, `app/(public)/page.tsx`.

### Task 4: Login and register
Files: `components/features/auth/auth-card.tsx` (split layout).

### Task 5: Verify
Lint, tsc, unit tests, full Playwright, build; screenshots on desktop and phone (home, login, register, courses), overflow check, reduced-motion screenshot; commit; restart the dev server; send screenshots for approval.
