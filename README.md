# Aimers by Armaan Sood

Online coaching platform for PAU CET, PPMET, university entrance and agriculture competitive examinations.

- Design: [`docs/superpowers/specs/2026-12-16-aimers-platform-design.md`](docs/superpowers/specs/2026-12-16-aimers-platform-design.md)
- Plans: [`docs/superpowers/plans/`](docs/superpowers/plans/)

## Stack
Next.js 16 (App Router, Cache Components) · TypeScript · Tailwind CSS 4 · MongoDB Atlas (Mongoose) · Netlify

## Local setup
1. `npm install`
2. `cp .env.example .env.local` and set `MONGODB_URI` (an Atlas M0 cluster is fine for development).
   Optionally set `SEED_WHATSAPP_NUMBER`, `SEED_CONTACT_PHONE` and `SEED_CONTACT_EMAIL`.
3. `npm run seed`: inserts placeholder categories, courses, FAQs and site content. Safe to re-run; it never overwrites existing data.
4. `npm run dev` and open http://localhost:3000

## Scripts
| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / serve (**needs a reachable, seeded `MONGODB_URI`**, because pages are pre-rendered from the database) |
| `npm test` | Unit + integration tests (in-memory MongoDB; no setup needed) |
| `npm run test:e2e` | Playwright tests: start their own seeded in-memory database and dev server on port 3100 |
| `npm run lint` / `npm run typecheck` | Static checks |
| `npm run seed` | Seed the database in `.env.local` |

## How caching works
Pages are pre-rendered and cached. Content functions in `lib/content/` use `"use cache"` with a one-hour lifetime and a cache tag (`site-content`, `catalog`, `people`, `resources`), so edits made directly in the database appear within an hour. The admin panel (build step 3) will refresh the relevant tag immediately after each edit.

## Replacing the logo
Replace `public/brand/logo.svg` (for light backgrounds) and `public/brand/logo-light.svg` (for navy backgrounds). Keep a roughly 220×48 aspect ratio, or adjust `width`/`height` in `components/brand/logo.tsx`.

## Deploying to Netlify
1. Create a Netlify site from this repository (build command and publish directory come from `netlify.toml`).
2. Set environment variables: `MONGODB_URI` and `NEXT_PUBLIC_SITE_URL` (e.g. `https://aimers.in`).
3. In MongoDB Atlas → Network Access, allow `0.0.0.0/0` (Netlify has no fixed IPs) and use a strong, database-specific user.
4. Run `npm run seed` once against the production database (or add real content) before the first deploy.
5. Keep an eye on Netlify's monthly credits on the free plan.

## Content
Until the admin panel is built, content is edited directly in MongoDB (`sitecontents`, `courses`, `batches`, `faculties`, `testimonials`, `freeresources`, `faqs`).
Testimonials only appear when both `isPublished` and `consentRecorded` are `true`.
Enquiries from the website are saved in the `enquiries` collection.
