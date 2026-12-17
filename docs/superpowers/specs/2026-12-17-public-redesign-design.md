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
The hero's **answer sheet** card (OMR style), standing for the real test series:
- It shows 5 questions with bubbles A to D.
- On load, the chosen bubbles fill in gold one by one, and a score ("4 / 5 correct") counts up.
- With reduced motion it shows the finished state.
- It overlaps the founder photo frame, which uses the first faculty member's uploaded photo, or a navy and gold monogram until there is one.

Everything else stays calm. It's the only animation that plays without a person scrolling.

## Home layout
```
[Header: transparent on the dark hero; frosted white after scrolling]
[Hero: left-aligned headline, text, two buttons, exam links | right: photo frame + answer sheet + "Live classes on Google Meet" chip]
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

## Quality bar
- Content and admin-editable text are unchanged.
- The h1 and h2 names checked by the e2e suite stay the same.
- Reduced motion is respected.
- Nothing scrolls sideways at 360px.
- Keyboard focus is visible on dark and light surfaces.
- Headline contrast is AA or better.
- The hero renders without JavaScript (CSS animation only).
