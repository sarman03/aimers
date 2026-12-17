# Public site redesign: design spec

**Status:** approved by the client on 2026-12-17 (direction: bold modern edtech; placeholders for photos; rich but fast motion). Phase A: design system, header, footer, home, login and register. Phase B, after sign-off on Phase A screenshots: every other public page. Dashboards come later and are not touched now.

## Subject, audience, job
- **Subject:** online coaching for Punjab entrance exams: PAU CET (Punjab Agricultural University), PPMET, other university entrance tests and agriculture competitive exams.
- **Audience:** students aged 16 to 20 in Punjab, mostly on Android phones; parents check the site before paying.
- **Job:** get a visitor to open a course or take a free test, and give parents confidence (real teacher, real platform, clear prices).

## Tokens
| Name | Hex | Role |
|---|---|---|
| Night | `#050f24` | hero and dark sections, footer |
| Navy | `#0b1f3a` | brand ink, headings on light |
| Steel | `#1d3b6a` | dark-surface cards and lines |
| Gold | `#d6a92b` → `#f3d27a` | the one accent: primary buttons, filled answer bubbles, focus on dark |
| Mist | `#f3f6fb` | light section background (cool, not cream) |
| Slate | `#475569` | body text on light |

- **Type:** Bricolage Grotesque (display; tight tracking, 700 to 800, large sizes) and Instrument Sans (body and UI, 400 to 600). No all-caps eyebrow labels, and no single highlighted word in headlines.
- **Radius hierarchy:** 28px on feature panels, 20px on cards, 12px on inputs and buttons, and fully rounded on chips.
- **Scope:** new fonts and tokens apply inside the public layout only (`.theme-public`), so dashboards look exactly as before.

## Signature element
The hero is an **answer sheet** (OMR style), standing for the real test series. There is no image in the hero (client decision, 2026-12-17):
- The background is a grid of tiles; each tile holds one question number with bubbles A to D.
- On load, about half the questions fill in a gold answer, one by one. A few answered tiles, away from the text, glow and fade slowly.
- The grid fades out in the middle behind a soft gold glow, so the centred text stays clear; on phones only the side edges show.
- With reduced motion it shows the finished state.
- The founder photo frame lives in the About section, not the hero.

It's the only animation that plays without a person scrolling.

**Scroll animations (client decision, 2026-12-17):** sections across the public site animate once as they scroll into view (components/motion/motion.tsx). Headings rise, card grids and lists come in one after another, and two-column blocks slide in from their sides. Each plays once, and with reduced motion nothing moves. Legal pages stay still.

## Home layout
```
[Header: transparent on the dark hero; frosted white after scrolling]
[Hero: centred headline, text, two buttons, exam links, over the answer-sheet tile grid]
[Exam strip: exam names and what's included, scrolling sideways, pauses on hover, static with reduced motion]
[Courses & examinations: the first exam as a wide feature tile, the rest as smaller tiles]
[Featured courses: new course cards]
[How Aimers works: 3 real steps (learn live, practise, review your analysis), each with a small product mock-up]
[Why choose Aimers?: two-column icon list, not cards]
[About Aimers: founder photo frame + intro + vision and mission + real counts (exams, courses, free resources)]
[Faculty, free resources, FAQ preview (first 4)]
[Admission enquiry: a dark gold-lit band, form on a white card]
[Footer: dark, large logo, link columns, contact]
```

## Login and register
Split screen on desktop: a dark brand panel (headline, the 4 hero highlights, the small answer-sheet motif) beside a white form panel. On phones, a short dark band sits above the form. The same component serves guardian consent.

## Other public pages (Phase B)
- Every page opens with the same dark header: a breadcrumb (Home / page), a large display title and a strip of the answer-sheet grid on the right (hidden on phones). Course, exam and faculty pages add chips, an exam icon or the avatar.
- Below it, pages use the home page's parts: section titles, 20px cards, FAQ-style accordions, the "Why choose" band and the founder frame (About).
- The footer's "Ready to start preparing?" panel is each page's closing call to action, so pages don't add their own.
- Legal pages: readable text with a sticky list of sections on desktop.

## Quality bar
- Content and admin-editable text are unchanged.
- The h1 and h2 names checked by the e2e suite stay the same.
- Reduced motion is respected.
- Nothing scrolls sideways at 360px.
- Keyboard focus is visible on dark and light surfaces.
- Headline contrast is AA or better.
- The hero renders without JavaScript (CSS animation only).
