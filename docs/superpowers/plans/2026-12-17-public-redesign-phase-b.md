# Public redesign Phase B: remaining public pages

**Goal:** bring every public page other than home, login and register onto the Phase A design system.

**Spec:** docs/superpowers/specs/2026-12-17-public-redesign-design.md

## Global constraints
- Content and admin-editable text are unchanged. Every h1 still matches tests/e2e/routes.ts; "Our faculty" (in #faculty) and "Syllabus" stay h2s. Prices, "Buy Now" links, `[data-mobile-cta]` and the enquiry form are unchanged in behaviour.
- No all-caps eyebrow labels, no middle-dot meta strings, no images in page headers.
- Scroll reveals use components/motion/motion.tsx; legal pages stay still.
- Nothing scrolls sideways at 360px; focus visible on dark and light surfaces.

## Tasks
1. **Shared pieces**
   - `HeroSheet` gets a `side` variant: the grid shows only on the right, fading out towards the text, and is hidden on phones.
   - `PageHero` is rebuilt: night background and grain, side sheet, a breadcrumb (Home / page) instead of the eyebrow, display h1, optional `media` (shown left of the text) and `children` (shown under the text).
   - ~~New `CtaBand`~~: dropped during review. The footer already opens with a "Ready to start preparing?" panel on every page, so a second dark band above it was redundant.
   - New `FeatureGrid` (icon, title, line) shared by study material and test series.
   - The public `<main>` clips sideways overflow (`overflow-x: clip`) so blocks sliding in from a side never cause sideways scrolling on phones.
   - `SectionHeading` is removed; its users switch to `SectionTitle`.
   - `FacultyCard` and `FreeResourceCard` get the 20px card style, display-font titles and the course card's hover. `EmptyState` moves to 20px radius.
   - Remove the unused `CategoryCard` and `WhyChooseGrid` (About uses the home `WhyChoose` band).
2. **About:** the founder frame beside "Our story"; vision as a large quote with the mission checklist on mist; the "Why choose" dark band; the faculty grid last (so the dark band does not run into the dark footer).
3. **Contact:** detail tiles with sentence-case labels, a WhatsApp panel with the logo, the form on a 28px card.
4. **Courses list and exam page:** chip nav in the new style, display-font group titles; the exam page shows its icon in the header.
5. **Course detail:** PageHero with breadcrumb, badge and validity; highlights on mist; syllabus accordion as on the home FAQ; batch cards; the price card at 28px with the gold `cta` button; the mobile bar uses `cta`.
6. **Faculty profile:** PageHero with the avatar as media and subject chips; bio and facts card with sentence-case labels.
7. **FAQ, free resources, study material, test series:** new headings, cards and accordions; test-series steps as a numbered sequence (it is a real sequence).
8. **Legal pages:** new header, readable prose, and on desktop a sticky list of sections (anchor links).
9. **Verify:** lint, `npx tsc --noEmit`, `npm test`, full Playwright, `npx next build`, desktop and phone screenshots of every page, and an overflow check at 360px.
