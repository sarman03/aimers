# Public Website Implementation Plan (Build Step 1)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the Aimers public website: home, about, exam categories, courses, faculty, results, free resources, test series, study material, FAQ, contact with a working enquiry form, and legal pages. Include the minimum foundation underneath it: the Next.js project, navy/gold theme, MongoDB connection, models and seed data.

**Architecture:**
- One Next.js 16 App Router app. Public pages live in the `app/(public)` route group and share one layout (header, footer, floating WhatsApp button).
- Every page reads content from MongoDB through a small content layer in `lib/content`. Each function there returns plain, serialisable objects.
- `scripts/seed.ts` fills the database with placeholder content. It is idempotent and never overwrites existing data. The Phase 1 admin screens will later edit the same documents.
- Pages are ISR (`revalidate = 3600`) so that Netlify credits are spent only on dashboards and the API.

**Tech Stack:**
- Next.js 16 (App Router, Turbopack), React 19, TypeScript
- Tailwind CSS 4 (CSS-first `@theme`)
- Mongoose 9 on MongoDB Atlas
- Zod 4, lucide-react, clsx + tailwind-merge
- Testing: Vitest 4 + mongodb-memory-server, Playwright
- Scripts: tsx
- Deploy: Netlify

**Spec:** `docs/superpowers/specs/2026-12-16-aimers-platform-design.md` (sections 2, 3, 5.2, 5.6, 6.1, 7, 8, 11 step 1)

## Global Constraints

- Node ≥ 20.9 (local is 24; Netlify set to 22). Package manager: npm.
- Application code must not depend on any one host. The only Netlify-specific file is `netlify.toml`.
- The database is reached only through `MONGODB_URI`. The connection is cached on `globalThis` with `maxPoolSize: 10`.
- Brand colours (exact values):
  - Navy 900 `#0B1F3A`, Navy 700 `#16325C`, Navy 50 `#EEF2F8`
  - Gold 500 `#C9A227`, Gold 300 `#E6C65C`, Gold 50 `#FBF6E6`
  - Gold is never used for body text on white.
- Fonts: Plus Jakarta Sans for headings (`font-display`) and Inter for body text, both loaded through `next/font`.
- Logo: a single `<Logo />` component reads `/public/brand/logo.svg`. A placeholder wordmark ships until the client provides the logo.
- Design mobile-first, with breakpoints at 640, 768, 1024 and 1280 px (Tailwind defaults).
- Language is English. Currency is INR. Course `price` and `mrp` are stored in **whole rupees**. Dates are shown in the `Asia/Kolkata` timezone.
- **Never fabricate social proof.** The seed creates no testimonials, results, student counts or faculty other than the founder. Sections with no data are hidden, or show an honest empty state.
- Testimonials are shown only when both `isPublished` and `consentRecorded` are true.
- `app/(public)/layout.tsx` exports `revalidate = 3600`, because the layout reads footer and WhatsApp content from the database. Every page that reads the database also exports `revalidate = 3600`. Every dynamic `[slug]` page exports `generateStaticParams() { return [] }`, so pages are generated on first request and then cached.
- In Next 16, `params` is a `Promise` and must be awaited.
- Use the `@/` import alias, which maps to the repository root.

## File Structure

```
app/
  layout.tsx                         root: <html>, fonts, metadataBase, skip link
  globals.css                        Tailwind import + @theme brand tokens
  not-found.tsx                      404
  sitemap.ts, robots.ts              SEO
  (public)/
    layout.tsx                       Header + Footer + WhatsAppButton (loads site content)
    page.tsx                         Home
    about/page.tsx
    courses/page.tsx
    courses/[slug]/page.tsx
    exams/[slug]/page.tsx
    faculty/page.tsx
    faculty/[slug]/page.tsx
    results/page.tsx
    free-resources/page.tsx
    test-series/page.tsx
    study-material/page.tsx
    faq/page.tsx
    contact/page.tsx
    privacy/page.tsx, terms/page.tsx, refund-policy/page.tsx
    login/page.tsx, register/page.tsx   placeholders until build step 2
components/
  ui/            button.tsx, container.tsx, section-heading.tsx, badge.tsx, avatar.tsx, page-hero.tsx, empty-state.tsx
  brand/         logo.tsx, header.tsx, footer.tsx, whatsapp-button.tsx
  seo/           json-ld.tsx
  features/
    public/      course-card.tsx, faculty-card.tsx, testimonial-card.tsx, category-card.tsx,
                 free-resource-card.tsx, enquiry-form.tsx, legal-page.tsx, why-choose-grid.tsx
    home/        hero.tsx, exam-categories.tsx, featured-courses.tsx, why-choose.tsx, about-preview.tsx,
                 faculty-preview.tsx, results-preview.tsx, free-resources-preview.tsx, enquiry-section.tsx
lib/
  utils.ts                 cn()
  format.ts                formatINR, discountPercent, formatValidity, formatDate
  seo.ts                   getSiteUrl, absoluteUrl, buildMetadata, organizationJsonLd, courseJsonLd, faqJsonLd
  whatsapp.ts              normalizeIndianNumber, buildWhatsAppLink
  rate-limit.ts            checkRateLimit
  db/connect.ts            connectDB, disconnectDB
  db/models/*.ts + index.ts
  content/types.ts         DTO types
  content/site-content.ts  site content types, DEFAULT_SITE_CONTENT, getSiteContent
  content/catalog.ts       listExamCategories, getExamCategory, listCourses, getCourse
  content/people.ts        listFaculty, getFaculty, listTestimonials
  content/resources.ts     listFreeResources, listFaqs
  enquiries/purposes.ts    ENQUIRY_PURPOSES, labels
  enquiries/schema.ts      enquirySchema
  enquiries/create-enquiry.ts
  enquiries/actions.ts     submitEnquiry server action
  seed/seed-data.ts, seed/seed.ts
scripts/seed.ts, scripts/e2e-server.ts
public/brand/logo.svg, public/brand/logo-light.svg
tests/
  helpers/db.ts
  unit/*.test.ts
  integration/*.test.ts
  e2e/routes.ts, e2e/smoke.spec.ts, e2e/layout.spec.ts, e2e/enquiry.spec.ts
vitest.config.ts, playwright.config.ts, netlify.toml, .env.example, README.md
```

## Amendment (made during execution, 2026-12-16): Next.js 16.5 Cache Components

The Next.js 16.5 scaffold enables `cacheComponents: true` and `partialPrefetching: true` by default. The docs say both become mandatory in the next major version, so we **keep them**. This changes the caching approach used in the tasks below:

- **No `export const revalidate`** in any page, layout or sitemap. It isn't compatible with Cache Components.
- **Every content-layer function that reads MongoDB** starts with `"use cache"`, then calls `cacheLife("hours")` and `cacheTag(...)`:
  - `site-content` in `lib/content/site-content.ts`
  - `catalog` in `lib/content/catalog.ts`
  - `people` in `lib/content/people.ts`
  - `resources` in `lib/content/resources.ts`
  The admin panel (build step 3) calls `revalidateTag` on these tags. In Vitest, `next/cache` is aliased to a no-op stub (`tests/helpers/next-cache-stub.ts`).
- **`generateStaticParams` must not return `[]`.** It returns the real slugs from the content layer, or `[{ slug: "__placeholder__" }]` when there are none. The page calls `notFound()` for unknown slugs, including the placeholder. Slugs not listed are rendered on their first request and then cached.
- **Current time:** the footer's copyright year is rendered by a small `"use cache"` server component (`CopyrightYear`), because `new Date()` is not allowed during prerendering outside a cached scope.
- `app/layout.tsx` keeps the scaffold's `LayoutProps<"/">` typing. `next.config.ts` keeps the scaffold's Turbopack Tailwind loader.
- Tasks 1–8 are otherwise unchanged. Where Tasks 9–14 show `export const revalidate = 3600;`, leave it out.

---

### Task 1: Project scaffold and tooling

**Files:**
- Create: Next.js scaffold at the repository root, `vitest.config.ts`, `.env.example`, `netlify.toml`, `lib/utils.ts`, `tests/unit/utils.test.ts`
- Modify: `package.json` (scripts), `.gitignore`
- Delete: `app/page.tsx`, `public/*.svg` (create-next-app defaults)

**Interfaces:**
- Produces: `cn(...inputs: ClassValue[]): string` in `lib/utils.ts`. npm scripts: `dev`, `build`, `start`, `lint`, `typecheck`, `test`, `test:e2e`, `seed`.

- [ ] **Step 1: Scaffold into a temporary folder and move it in**

The repository already contains `docs/`, which create-next-app treats as a conflict, so scaffold into a subfolder first:

```bash
cd /Users/sarman/projects/armansood
npx create-next-app@latest aimers-scaffold --ts --tailwind --eslint --app --no-src-dir \
  --import-alias "@/*" --use-npm --disable-git --skip-install --no-react-compiler --yes
rsync -a aimers-scaffold/ ./ && rm -rf aimers-scaffold
rm -f app/page.tsx public/*.svg
```

If your create-next-app version rejects a flag, drop that flag and answer the prompts this way: TypeScript yes, ESLint yes, Tailwind yes, `src/` no, App Router yes, alias `@/*`, React Compiler no.

- [ ] **Step 2: Install dependencies**

```bash
npm install
npm install mongoose zod clsx tailwind-merge lucide-react
npm install -D vitest mongodb-memory-server tsx @playwright/test
npx playwright install chromium
```

- [ ] **Step 3: Add scripts to `package.json`**

Set the `"scripts"` block to:

```json
{
  "dev": "next dev",
  "build": "next build",
  "start": "next start",
  "lint": "eslint .",
  "typecheck": "tsc --noEmit",
  "test": "vitest run",
  "test:watch": "vitest",
  "test:e2e": "playwright test",
  "seed": "node --env-file=.env.local --import tsx scripts/seed.ts"
}
```

- [ ] **Step 4: Create `vitest.config.ts`**

```ts
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL(".", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts"],
    hookTimeout: 120_000,
    testTimeout: 20_000,
    fileParallelism: false,
  },
});
```

- [ ] **Step 5: Create `.env.example` and allow it through `.gitignore`**

`.env.example`:

```bash
# MongoDB Atlas connection string (never commit the real value)
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/aimers?retryWrites=true&w=majority
# Public base URL, used for canonical links, the sitemap and Open Graph
NEXT_PUBLIC_SITE_URL=http://localhost:3000
# Optional: used only by `npm run seed` when it first creates contact and WhatsApp content
SEED_WHATSAPP_NUMBER=
SEED_CONTACT_PHONE=
SEED_CONTACT_EMAIL=
```

Add these lines to the end of `.gitignore`:

```
!.env.example
/test-results/
/playwright-report/
```

- [ ] **Step 6: Create `netlify.toml`**

```toml
[build]
  command = "npm run build"
  publish = ".next"

[build.environment]
  NODE_VERSION = "22"
```

Netlify detects Next.js and applies its Next.js runtime automatically. No plugin entry is needed.

- [ ] **Step 7: Write the failing test for `cn`**

`tests/unit/utils.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { cn } from "@/lib/utils";

describe("cn", () => {
  it("joins classes and drops falsy values", () => {
    expect(cn("a", false && "b", undefined, "c")).toBe("a c");
  });
  it("lets later Tailwind classes win over conflicting earlier ones", () => {
    expect(cn("px-2 py-1", "px-4")).toBe("py-1 px-4");
  });
});
```

- [ ] **Step 8: Run the test and check that it fails**

Run: `npm test -- tests/unit/utils.test.ts`
Expected: FAIL, because `@/lib/utils` cannot be resolved.

- [ ] **Step 9: Implement `lib/utils.ts`**

```ts
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
```

- [ ] **Step 10: Run the test and check that it passes**

Run: `npm test -- tests/unit/utils.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 11: Initialise git and commit**

```bash
git init
git add -A
git commit -m "chore: scaffold Next.js app with tooling (vitest, playwright, netlify)"
```

---

### Task 2: Brand theme, fonts, logo and UI primitives

**Files:**
- Create: `lib/format.ts`, `tests/unit/format.test.ts`, `public/brand/logo.svg`, `public/brand/logo-light.svg`, `components/brand/logo.tsx`, `components/ui/{button,container,section-heading,badge,avatar,page-hero,empty-state}.tsx`
- Modify: `app/globals.css` (replace), `app/layout.tsx` (replace)

**Interfaces:**
- Consumes: `cn` from Task 1.
- Produces:
  - `formatINR(rupees: number): string`, e.g. `"₹4,999"`
  - `discountPercent(price: number, mrp: number | null): number | null`
  - `formatValidity(days: number): string`
  - `formatDate(iso: string): string`, e.g. `"15 Jan 2027"`
  - `<Logo variant?: "dark" | "light" className? />`
  - `<Button variant? size? />` and `<ButtonLink href variant? size? />`, where variant is `"primary" | "secondary" | "outline" | "outline-light" | "ghost"` and size is `"sm" | "md" | "lg"`. Also `buttonClasses(opts)`.
  - `<Container className? />`
  - `<SectionHeading eyebrow? title description? align?: "left" | "center" />`
  - `<Badge tone?: "gold" | "navy" | "green" />`
  - `<Avatar name photo? size?: number />`
  - `<PageHero eyebrow? title description? />` (renders the page `<h1>`)
  - `<EmptyState title description? action? />`

- [ ] **Step 1: Write failing tests for the formatters**

`tests/unit/format.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { discountPercent, formatDate, formatINR, formatValidity } from "@/lib/format";

describe("formatINR", () => {
  it("formats whole rupees in Indian grouping with no decimals", () => {
    expect(formatINR(4999)).toBe("₹4,999");
    expect(formatINR(125000)).toBe("₹1,25,000");
  });
});

describe("discountPercent", () => {
  it("returns the rounded percentage saved", () => {
    expect(discountPercent(7999, 9999)).toBe(20);
  });
  it("returns null when there is no MRP or no saving", () => {
    expect(discountPercent(4999, null)).toBeNull();
    expect(discountPercent(4999, 4999)).toBeNull();
    expect(discountPercent(4999, 3000)).toBeNull();
  });
});

describe("formatValidity", () => {
  it("speaks in years for multiples of 365", () => {
    expect(formatValidity(365)).toBe("1 year access");
    expect(formatValidity(730)).toBe("2 years access");
  });
  it("falls back to days", () => {
    expect(formatValidity(180)).toBe("180 days access");
  });
});

describe("formatDate", () => {
  it("formats in Asia/Kolkata as day month year", () => {
    expect(formatDate("2027-01-14T20:00:00.000Z")).toBe("15 Jan 2027");
  });
});
```

- [ ] **Step 2: Run the tests and check that they fail**

Run: `npm test -- tests/unit/format.test.ts`
Expected: FAIL, because the module is not found.

- [ ] **Step 3: Implement `lib/format.ts`**

```ts
const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

export function formatINR(rupees: number): string {
  return inr.format(rupees);
}

export function discountPercent(price: number, mrp: number | null): number | null {
  if (mrp === null || mrp <= price) return null;
  return Math.round(((mrp - price) / mrp) * 100);
}

export function formatValidity(days: number): string {
  if (days % 365 === 0) {
    const years = days / 365;
    return `${years} ${years === 1 ? "year" : "years"} access`;
  }
  return `${days} days access`;
}

const dateFmt = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

export function formatDate(iso: string): string {
  return dateFmt.format(new Date(iso));
}
```

- [ ] **Step 4: Run the tests and check that they pass**

Run: `npm test -- tests/unit/format.test.ts`
Expected: PASS (6 tests).

- [ ] **Step 5: Replace `app/globals.css` with the brand theme**

```css
@import "tailwindcss";

@theme {
  --color-navy-50: #eef2f8;
  --color-navy-100: #d6deec;
  --color-navy-200: #aebdd8;
  --color-navy-300: #7d93bd;
  --color-navy-500: #2f4f86;
  --color-navy-700: #16325c;
  --color-navy-800: #102847;
  --color-navy-900: #0b1f3a;
  --color-navy-950: #071428;

  --color-gold-50: #fbf6e6;
  --color-gold-100: #f5e9c2;
  --color-gold-300: #e6c65c;
  --color-gold-400: #d8b23e;
  --color-gold-500: #c9a227;
  --color-gold-600: #a8851c;
  --color-gold-700: #836715;
}

@theme inline {
  --font-sans: var(--font-inter), ui-sans-serif, system-ui, sans-serif;
  --font-display: var(--font-jakarta), var(--font-inter), ui-sans-serif, sans-serif;
}

html {
  scroll-behavior: smooth;
}

body {
  @apply bg-white font-sans text-slate-700 antialiased;
}

h1, h2, h3, h4 {
  @apply font-display text-navy-900;
}
```

- [ ] **Step 6: Replace `app/layout.tsx` (root layout)**

```tsx
import type { Metadata, Viewport } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  weight: ["500", "600", "700", "800"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: "Aimers by Armaan Sood",
  description: "Online coaching for PAU CET, PPMET and agriculture entrance examinations.",
};

export const viewport: Viewport = { themeColor: "#0B1F3A" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${jakarta.variable}`}>
      <body>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-md focus:bg-gold-500 focus:px-4 focus:py-2 focus:text-navy-950"
        >
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
```

- [ ] **Step 7: Create placeholder logo files**

`public/brand/logo.svg` (for light backgrounds):

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 48" role="img" aria-label="Aimers by Armaan Sood">
  <rect x="0" y="4" width="40" height="40" rx="10" fill="#0B1F3A"/>
  <path d="M20 12 L31 36 H26.5 L24.2 30.5 H15.8 L13.5 36 H9 Z M17.3 26.8 H22.7 L20 20.2 Z" fill="#C9A227"/>
  <text x="50" y="27" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="22" font-weight="800" fill="#0B1F3A" letter-spacing="1.5">AIMERS</text>
  <text x="51" y="42" font-family="Inter, Arial, sans-serif" font-size="10.5" font-weight="600" fill="#A8851C" letter-spacing="0.6">BY ARMAAN SOOD</text>
</svg>
```

`public/brand/logo-light.svg` (for navy backgrounds): copy the file above, then change the square's `fill` to `#C9A227`, the `<path>` fill to `#0B1F3A`, the "AIMERS" text fill to `#FFFFFF`, and the tagline fill to `#E6C65C`.

- [ ] **Step 8: Create `components/brand/logo.tsx`**

```tsx
import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

type LogoProps = { variant?: "dark" | "light"; className?: string };

/** Logo slot. Replace /public/brand/logo.svg and logo-light.svg with the client's files. */
export function Logo({ variant = "dark", className }: LogoProps) {
  const src = variant === "light" ? "/brand/logo-light.svg" : "/brand/logo.svg";
  return (
    <Link href="/" aria-label="Aimers by Armaan Sood — home" className={cn("inline-flex shrink-0", className)}>
      <Image src={src} alt="Aimers by Armaan Sood" width={176} height={38} priority />
    </Link>
  );
}
```

- [ ] **Step 9: Create the UI primitives**

`components/ui/button.tsx`:

```tsx
import Link from "next/link";
import type { ButtonHTMLAttributes, ComponentProps } from "react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "secondary" | "outline" | "outline-light" | "ghost";
type Size = "sm" | "md" | "lg";

const variants: Record<Variant, string> = {
  primary: "bg-gold-500 text-navy-950 hover:bg-gold-400 focus-visible:outline-gold-500",
  secondary: "bg-navy-900 text-white hover:bg-navy-800 focus-visible:outline-navy-900",
  outline: "border border-navy-900 text-navy-900 hover:bg-navy-50 focus-visible:outline-navy-900",
  "outline-light": "border border-white/40 text-white hover:bg-white/10 focus-visible:outline-white",
  ghost: "text-navy-900 hover:bg-navy-50 focus-visible:outline-navy-900",
};

const sizes: Record<Size, string> = {
  sm: "h-9 px-3 text-sm",
  md: "h-11 px-5 text-sm",
  lg: "h-12 px-6 text-base",
};

export function buttonClasses(opts: { variant?: Variant; size?: Size; className?: string } = {}): string {
  const { variant = "primary", size = "md", className } = opts;
  return cn(
    "inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors",
    "focus-visible:outline-2 focus-visible:outline-offset-2 disabled:pointer-events-none disabled:opacity-60",
    variants[variant],
    sizes[size],
    className,
  );
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size };

export function Button({ variant, size, className, ...props }: ButtonProps) {
  return <button className={buttonClasses({ variant, size, className })} {...props} />;
}

type ButtonLinkProps = ComponentProps<typeof Link> & { variant?: Variant; size?: Size };

export function ButtonLink({ variant, size, className, ...props }: ButtonLinkProps) {
  return <Link className={buttonClasses({ variant, size, className })} {...props} />;
}
```

`components/ui/container.tsx`:

```tsx
import { cn } from "@/lib/utils";

export function Container({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8", className)}>{children}</div>;
}
```

`components/ui/section-heading.tsx`:

```tsx
import { cn } from "@/lib/utils";

type Props = { eyebrow?: string; title: string; description?: string; align?: "left" | "center"; className?: string };

export function SectionHeading({ eyebrow, title, description, align = "center", className }: Props) {
  return (
    <div className={cn("max-w-2xl", align === "center" && "mx-auto text-center", className)}>
      {eyebrow && <p className="text-xs font-bold uppercase tracking-[0.18em] text-gold-600">{eyebrow}</p>}
      <h2 className="mt-2 text-2xl font-bold sm:text-3xl">{title}</h2>
      {description && <p className="mt-3 text-base text-slate-600">{description}</p>}
    </div>
  );
}
```

`components/ui/badge.tsx`:

```tsx
import { cn } from "@/lib/utils";

const tones = {
  gold: "bg-gold-50 text-gold-700 ring-gold-300/60",
  navy: "bg-navy-50 text-navy-700 ring-navy-200",
  green: "bg-emerald-50 text-emerald-700 ring-emerald-200",
} as const;

export function Badge({ tone = "navy", className, children }: { tone?: keyof typeof tones; className?: string; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset", tones[tone], className)}>
      {children}
    </span>
  );
}
```

`components/ui/avatar.tsx`:

```tsx
import Image from "next/image";
import { cn } from "@/lib/utils";

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

export function Avatar({ name, photo, size = 96, className }: { name: string; photo?: string | null; size?: number; className?: string }) {
  if (photo) {
    return (
      <Image src={photo} alt={name} width={size} height={size} className={cn("rounded-full object-cover", className)} style={{ width: size, height: size }} />
    );
  }
  return (
    <div
      aria-hidden
      className={cn("flex items-center justify-center rounded-full bg-navy-900 font-display font-bold text-gold-300", className)}
      style={{ width: size, height: size, fontSize: size / 2.8 }}
    >
      {initials(name)}
    </div>
  );
}
```

`components/ui/page-hero.tsx`:

```tsx
import { Container } from "./container";

export function PageHero({ eyebrow, title, description }: { eyebrow?: string; title: string; description?: string }) {
  return (
    <section className="bg-gradient-to-br from-navy-950 via-navy-900 to-navy-700 py-14 text-white sm:py-20">
      <Container>
        {eyebrow && <p className="text-xs font-bold uppercase tracking-[0.18em] text-gold-300">{eyebrow}</p>}
        <h1 className="mt-2 max-w-3xl text-3xl font-extrabold text-white sm:text-4xl">{title}</h1>
        {description && <p className="mt-4 max-w-2xl text-base text-navy-100 sm:text-lg">{description}</p>}
      </Container>
    </section>
  );
}
```

`components/ui/empty-state.tsx`:

```tsx
export function EmptyState({ title, description, action }: { title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-navy-200 bg-navy-50/50 px-6 py-12 text-center">
      <p className="font-display text-lg font-semibold text-navy-900">{title}</p>
      {description && <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">{description}</p>}
      {action && <div className="mt-6 flex justify-center">{action}</div>}
    </div>
  );
}
```

- [ ] **Step 10: Typecheck and lint**

Run: `npm run typecheck && npm run lint`
Expected: no errors.

- [ ] **Step 11: Commit**

```bash
git add -A
git commit -m "feat: add navy/gold theme, fonts, logo slot and UI primitives"
```

---

### Task 3: Database connection and models

**Files:**
- Create: `lib/db/connect.ts`, `lib/db/models/{exam-category,subject,faculty,course,batch,testimonial,free-resource,faq,site-content,enquiry,rate-limit,index}.ts`, `tests/helpers/db.ts`, `tests/integration/db.test.ts`

**Interfaces:**
- Produces:
  - `connectDB(uri?: string): Promise<typeof mongoose>` and `disconnectDB(): Promise<void>`
  - Models `ExamCategory`, `Subject`, `Faculty`, `Course`, `Batch`, `Testimonial`, `FreeResource`, `Faq`, `SiteContent`, `Enquiry`, `RateLimit`, all exported from `@/lib/db/models`
  - Test helpers `startTestDB()`, `stopTestDB()`, `clearTestDB()`

- [ ] **Step 1: Write the test helper `tests/helpers/db.ts`**

```ts
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import { connectDB, disconnectDB } from "@/lib/db/connect";

let mongod: MongoMemoryServer | null = null;

export async function startTestDB(): Promise<void> {
  mongod = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongod.getUri("aimers-test");
  await connectDB();
}

export async function stopTestDB(): Promise<void> {
  await disconnectDB();
  await mongod?.stop();
  mongod = null;
}

export async function clearTestDB(): Promise<void> {
  const collections = await mongoose.connection.db!.collections();
  await Promise.all(collections.map((c) => c.deleteMany({})));
}
```

The first run downloads a MongoDB binary of about 100 MB, which takes a minute.

- [ ] **Step 2: Write the failing integration test**

`tests/integration/db.test.ts`:

```ts
import mongoose from "mongoose";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectDB } from "@/lib/db/connect";
import { Course, ExamCategory } from "@/lib/db/models";
import { startTestDB, stopTestDB } from "../helpers/db";

beforeAll(startTestDB);
afterAll(stopTestDB);

describe("connectDB", () => {
  it("reuses one cached connection", async () => {
    const a = await connectDB();
    const b = await connectDB();
    expect(a).toBe(b);
    expect(mongoose.connection.readyState).toBe(1);
  });
});

describe("models", () => {
  it("applies course defaults (365-day validity, published, not free)", async () => {
    const cat = await ExamCategory.create({ name: "PAU CET", shortName: "PAU CET", slug: "pau-cet" });
    const course = await Course.create({ title: "Complete Course", slug: "complete", examCategory: cat._id, price: 4999 });
    expect(course.validityDays).toBe(365);
    expect(course.isPublished).toBe(true);
    expect(course.isFree).toBe(false);
    expect(course.mrp).toBeNull();
  });

  it("lowercases slugs", async () => {
    const cat = await ExamCategory.create({ name: "PPMET", shortName: "PPMET", slug: "PPMET" });
    expect(cat.slug).toBe("ppmet");
  });
});
```

- [ ] **Step 3: Run the test and check that it fails**

Run: `npm test -- tests/integration/db.test.ts`
Expected: FAIL, because `@/lib/db/connect` is not found.

- [ ] **Step 4: Implement `lib/db/connect.ts`**

```ts
import mongoose from "mongoose";

type Cache = { conn: typeof mongoose | null; promise: Promise<typeof mongoose> | null };

const g = globalThis as unknown as { _aimersMongoose?: Cache };
const cache: Cache = g._aimersMongoose ?? (g._aimersMongoose = { conn: null, promise: null });

export async function connectDB(uri: string | undefined = process.env.MONGODB_URI): Promise<typeof mongoose> {
  if (cache.conn) return cache.conn;
  if (!uri) throw new Error("MONGODB_URI is not set. Copy .env.example to .env.local and fill it in.");
  cache.promise ??= mongoose.connect(uri, { maxPoolSize: 10, serverSelectionTimeoutMS: 10_000 });
  try {
    cache.conn = await cache.promise;
  } catch (err) {
    cache.promise = null;
    throw err;
  }
  return cache.conn;
}

export async function disconnectDB(): Promise<void> {
  await mongoose.disconnect();
  cache.conn = null;
  cache.promise = null;
}
```

- [ ] **Step 5: Implement the models**

Every model uses the HMR-safe pattern `models.X ?? model("X", schema)`.

`lib/db/models/exam-category.ts`:

```ts
import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const schema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    shortName: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, default: "" },
    order: { type: Number, default: 0 },
    isPublished: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export type ExamCategoryDoc = InferSchemaType<typeof schema>;
export const ExamCategory: Model<ExamCategoryDoc> =
  (models.ExamCategory as Model<ExamCategoryDoc>) ?? model<ExamCategoryDoc>("ExamCategory", schema);
```

`lib/db/models/subject.ts`:

```ts
import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const schema = new Schema(
  {
    name: { type: String, required: true, unique: true, trim: true },
    examCategories: [{ type: Schema.Types.ObjectId, ref: "ExamCategory" }],
  },
  { timestamps: true },
);

export type SubjectDoc = InferSchemaType<typeof schema>;
export const Subject: Model<SubjectDoc> = (models.Subject as Model<SubjectDoc>) ?? model<SubjectDoc>("Subject", schema);
```

`lib/db/models/faculty.ts`:

```ts
import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const schema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    photo: { type: String, default: null },
    title: { type: String, default: "" },
    qualifications: { type: String, default: "" },
    university: { type: String, default: "" },
    background: { type: String, default: "" },
    specialisation: { type: String, default: "" },
    subjectsAtAimers: { type: [String], default: [] },
    bio: { type: String, default: "" },
    experience: { type: String, default: "" },
    order: { type: Number, default: 0 },
    isPublished: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export type FacultyDoc = InferSchemaType<typeof schema>;
export const Faculty: Model<FacultyDoc> = (models.Faculty as Model<FacultyDoc>) ?? model<FacultyDoc>("Faculty", schema);
```

`lib/db/models/course.ts`:

```ts
import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const syllabusSection = new Schema({ title: { type: String, required: true }, items: { type: [String], default: [] } }, { _id: false });

const schema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    examCategory: { type: Schema.Types.ObjectId, ref: "ExamCategory", required: true, index: true },
    description: { type: String, default: "" },
    highlights: { type: [String], default: [] },
    syllabus: { type: [syllabusSection], default: [] },
    subjects: [{ type: Schema.Types.ObjectId, ref: "Subject" }],
    faculty: [{ type: Schema.Types.ObjectId, ref: "Faculty" }],
    thumbnail: { type: String, default: null },
    price: { type: Number, required: true, min: 0 }, // whole rupees
    mrp: { type: Number, default: null, min: 0 }, // whole rupees
    validityDays: { type: Number, default: 365, min: 1 },
    durationText: { type: String, default: "" },
    order: { type: Number, default: 0 },
    isPublished: { type: Boolean, default: true },
    isFree: { type: Boolean, default: false },
  },
  { timestamps: true },
);

export type CourseDoc = InferSchemaType<typeof schema>;
export const Course: Model<CourseDoc> = (models.Course as Model<CourseDoc>) ?? model<CourseDoc>("Course", schema);
```

`lib/db/models/batch.ts`:

```ts
import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const schema = new Schema(
  {
    course: { type: Schema.Types.ObjectId, ref: "Course", required: true, index: true },
    name: { type: String, required: true, trim: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, default: null },
    isOpenForEnrolment: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export type BatchDoc = InferSchemaType<typeof schema>;
export const Batch: Model<BatchDoc> = (models.Batch as Model<BatchDoc>) ?? model<BatchDoc>("Batch", schema);
```

`lib/db/models/testimonial.ts`:

```ts
import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const schema = new Schema(
  {
    studentName: { type: String, required: true, trim: true },
    photo: { type: String, default: null },
    exam: { type: String, required: true },
    year: { type: Number, required: true },
    achievement: { type: String, default: "" },
    quote: { type: String, required: true },
    consentRecorded: { type: Boolean, default: false },
    isPublished: { type: Boolean, default: false },
    order: { type: Number, default: 0 },
  },
  { timestamps: true },
);

export type TestimonialDoc = InferSchemaType<typeof schema>;
export const Testimonial: Model<TestimonialDoc> =
  (models.Testimonial as Model<TestimonialDoc>) ?? model<TestimonialDoc>("Testimonial", schema);
```

`lib/db/models/free-resource.ts`:

```ts
import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

export const FREE_RESOURCE_TYPES = ["demo_lecture", "sample_test", "notes", "article"] as const;

const schema = new Schema(
  {
    type: { type: String, enum: FREE_RESOURCE_TYPES, required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    url: { type: String, required: true },
    order: { type: Number, default: 0 },
    isPublished: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export type FreeResourceDoc = InferSchemaType<typeof schema>;
export const FreeResource: Model<FreeResourceDoc> =
  (models.FreeResource as Model<FreeResourceDoc>) ?? model<FreeResourceDoc>("FreeResource", schema);
```

`lib/db/models/faq.ts`:

```ts
import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const schema = new Schema(
  {
    question: { type: String, required: true, unique: true, trim: true },
    answer: { type: String, required: true },
    category: { type: String, default: "General" },
    order: { type: Number, default: 0 },
    isPublished: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export type FaqDoc = InferSchemaType<typeof schema>;
export const Faq: Model<FaqDoc> = (models.Faq as Model<FaqDoc>) ?? model<FaqDoc>("Faq", schema);
```

`lib/db/models/site-content.ts`:

```ts
import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const schema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    data: { type: Schema.Types.Mixed, required: true },
  },
  { timestamps: true, minimize: false },
);

export type SiteContentDoc = InferSchemaType<typeof schema>;
export const SiteContent: Model<SiteContentDoc> =
  (models.SiteContent as Model<SiteContentDoc>) ?? model<SiteContentDoc>("SiteContent", schema);
```

`lib/db/models/enquiry.ts`:

```ts
import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const schema = new Schema(
  {
    name: { type: String, required: true },
    mobile: { type: String, required: true },
    email: { type: String, default: null },
    purpose: { type: String, enum: ["admission", "course", "support", "general"], required: true },
    message: { type: String, default: "" },
    source: { type: String, default: "contact" },
    status: { type: String, enum: ["new", "contacted", "closed"], default: "new", index: true },
  },
  { timestamps: true },
);

export type EnquiryDoc = InferSchemaType<typeof schema>;
export const Enquiry: Model<EnquiryDoc> = (models.Enquiry as Model<EnquiryDoc>) ?? model<EnquiryDoc>("Enquiry", schema);
```

`lib/db/models/rate-limit.ts`:

```ts
import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

const schema = new Schema({
  key: { type: String, required: true, unique: true },
  count: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true },
});
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type RateLimitDoc = InferSchemaType<typeof schema>;
export const RateLimit: Model<RateLimitDoc> =
  (models.RateLimit as Model<RateLimitDoc>) ?? model<RateLimitDoc>("RateLimit", schema);
```

`lib/db/models/index.ts`:

```ts
export * from "./exam-category";
export * from "./subject";
export * from "./faculty";
export * from "./course";
export * from "./batch";
export * from "./testimonial";
export * from "./free-resource";
export * from "./faq";
export * from "./site-content";
export * from "./enquiry";
export * from "./rate-limit";
```

- [ ] **Step 6: Run the test and check that it passes**

Run: `npm test -- tests/integration/db.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 7: Typecheck and commit**

```bash
npm run typecheck
git add -A
git commit -m "feat: add cached MongoDB connection and public content models"
```

---

### Task 4: Content layer (site content, catalogue, people, resources)

**Files:**
- Create: `lib/enquiries/purposes.ts`, `lib/content/types.ts`, `lib/content/site-content.ts`, `lib/content/catalog.ts`, `lib/content/people.ts`, `lib/content/resources.ts`, `tests/integration/content.test.ts`

**Interfaces:**
- Consumes: `connectDB` and the models from Task 3.
- Produces:
  - Enquiry purposes: `ENQUIRY_PURPOSES`, `type EnquiryPurpose`, `ENQUIRY_PURPOSE_LABELS: Record<EnquiryPurpose, string>`
  - Site content: `getSiteContent<K extends SiteContentKey>(key: K): Promise<SiteContentMap[K]>`, `DEFAULT_SITE_CONTENT`, and the types `SiteContentMap`, `SiteContentKey`, `WhyIcon`
  - Catalogue:
    - `listExamCategories(): Promise<ExamCategorySummary[]>`
    - `getExamCategory(slug): Promise<ExamCategorySummary | null>`
    - `listCourses(opts?: { categorySlug?: string }): Promise<CourseSummary[]>`
    - `getCourse(slug): Promise<CourseDetail | null>`
  - People:
    - `listFaculty(): Promise<FacultySummary[]>`
    - `getFaculty(slug): Promise<FacultyProfile | null>`
    - `listTestimonials(opts?: { limit?: number }): Promise<TestimonialItem[]>`
  - Resources:
    - `listFreeResources(opts?: { type?: FreeResourceType }): Promise<FreeResourceItem[]>`
    - `listFaqs(): Promise<FaqItem[]>`
  - The DTO types are in `lib/content/types.ts`.

- [ ] **Step 1: Create `lib/enquiries/purposes.ts`**

```ts
export const ENQUIRY_PURPOSES = ["admission", "course", "support", "general"] as const;
export type EnquiryPurpose = (typeof ENQUIRY_PURPOSES)[number];

export const ENQUIRY_PURPOSE_LABELS: Record<EnquiryPurpose, string> = {
  admission: "New admission",
  course: "Course enquiry",
  support: "Existing student support",
  general: "General enquiry",
};
```

- [ ] **Step 2: Create `lib/content/types.ts`**

```ts
export type ExamCategorySummary = { id: string; name: string; shortName: string; slug: string; description: string };

export type FacultySummary = {
  id: string;
  name: string;
  slug: string;
  photo: string | null;
  title: string;
  qualifications: string;
  specialisation: string;
  subjectsAtAimers: string[];
};

export type FacultyProfile = FacultySummary & { university: string; background: string; bio: string; experience: string };

export type CourseSummary = {
  id: string;
  title: string;
  slug: string;
  category: { name: string; shortName: string; slug: string };
  description: string;
  price: number;
  mrp: number | null;
  validityDays: number;
  durationText: string;
  thumbnail: string | null;
  isFree: boolean;
};

export type SyllabusSection = { title: string; items: string[] };
export type BatchSummary = { id: string; name: string; startDate: string; endDate: string | null };

export type CourseDetail = CourseSummary & {
  highlights: string[];
  syllabus: SyllabusSection[];
  subjects: string[];
  faculty: FacultySummary[];
  openBatches: BatchSummary[];
};

export type TestimonialItem = {
  id: string;
  studentName: string;
  photo: string | null;
  exam: string;
  year: number;
  achievement: string;
  quote: string;
};

export type FreeResourceType = "demo_lecture" | "sample_test" | "notes" | "article";
export type FreeResourceItem = { id: string; type: FreeResourceType; title: string; description: string; url: string };
export type FaqItem = { id: string; question: string; answer: string; category: string };
```

- [ ] **Step 3: Write the failing integration test**

`tests/integration/content.test.ts`:

```ts
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Batch, Course, ExamCategory, Faculty, Faq, FreeResource, SiteContent, Subject, Testimonial } from "@/lib/db/models";
import { DEFAULT_SITE_CONTENT, getSiteContent } from "@/lib/content/site-content";
import { getCourse, getExamCategory, listCourses, listExamCategories } from "@/lib/content/catalog";
import { getFaculty, listFaculty, listTestimonials } from "@/lib/content/people";
import { listFaqs, listFreeResources } from "@/lib/content/resources";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

async function makeCatalog() {
  const pau = await ExamCategory.create({ name: "PAU CET", shortName: "PAU CET", slug: "pau-cet", order: 1 });
  const hidden = await ExamCategory.create({ name: "Hidden", shortName: "H", slug: "hidden", order: 2, isPublished: false });
  const bio = await Subject.create({ name: "Biology" });
  const teacher = await Faculty.create({ name: "Armaan Sood", slug: "armaan-sood", order: 1 });
  const course = await Course.create({
    title: "Complete Course",
    slug: "complete",
    examCategory: pau._id,
    price: 7999,
    mrp: 9999,
    subjects: [bio._id],
    faculty: [teacher._id],
    syllabus: [{ title: "Biology", items: ["Genetics"] }],
    order: 2,
  });
  await Course.create({ title: "Crash Course", slug: "crash", examCategory: pau._id, price: 2999, order: 1 });
  await Course.create({ title: "Draft", slug: "draft", examCategory: pau._id, price: 1, isPublished: false });
  await Course.create({ title: "In hidden category", slug: "in-hidden", examCategory: hidden._id, price: 1 });
  await Batch.create({ course: course._id, name: "Morning 2027", startDate: new Date("2027-01-15T03:30:00Z") });
  await Batch.create({ course: course._id, name: "Closed", startDate: new Date("2026-06-01"), isOpenForEnrolment: false });
  return { pau, course };
}

describe("getSiteContent", () => {
  it("returns defaults when nothing is stored", async () => {
    expect(await getSiteContent("hero")).toEqual(DEFAULT_SITE_CONTENT.hero);
  });
  it("merges stored fields over defaults", async () => {
    await SiteContent.create({ key: "hero", data: { headline: "Custom headline" } });
    const hero = await getSiteContent("hero");
    expect(hero.headline).toBe("Custom headline");
    expect(hero.primaryCta).toEqual(DEFAULT_SITE_CONTENT.hero.primaryCta);
  });
});

describe("catalog", () => {
  it("lists only published categories in order", async () => {
    await makeCatalog();
    const cats = await listExamCategories();
    expect(cats.map((c) => c.slug)).toEqual(["pau-cet"]);
    expect(typeof cats[0]!.id).toBe("string");
    expect(await getExamCategory("hidden")).toBeNull();
  });

  it("lists published courses in published categories, ordered", async () => {
    await makeCatalog();
    const all = await listCourses();
    expect(all.map((c) => c.slug)).toEqual(["crash", "complete"]);
    expect(all[1]!.category).toEqual({ name: "PAU CET", shortName: "PAU CET", slug: "pau-cet" });
    expect(await listCourses({ categorySlug: "nope" })).toEqual([]);
  });

  it("returns course detail with names, faculty and only open batches", async () => {
    await makeCatalog();
    const c = await getCourse("complete");
    expect(c).not.toBeNull();
    expect(c!.subjects).toEqual(["Biology"]);
    expect(c!.faculty.map((f) => f.slug)).toEqual(["armaan-sood"]);
    expect(c!.openBatches).toEqual([
      { id: expect.any(String), name: "Morning 2027", startDate: "2027-01-15T03:30:00.000Z", endDate: null },
    ]);
    expect(c!.mrp).toBe(9999);
    expect(JSON.parse(JSON.stringify(c))).toEqual(c); // plain and serialisable
  });

  it("hides unpublished courses and courses in hidden categories", async () => {
    await makeCatalog();
    expect(await getCourse("draft")).toBeNull();
    expect(await getCourse("in-hidden")).toBeNull();
  });
});

describe("people", () => {
  it("lists published faculty and returns a profile", async () => {
    await Faculty.create({ name: "B", slug: "b", order: 2 });
    await Faculty.create({ name: "A", slug: "a", order: 1, bio: "Hello" });
    await Faculty.create({ name: "Hidden", slug: "h", isPublished: false });
    expect((await listFaculty()).map((f) => f.slug)).toEqual(["a", "b"]);
    expect((await getFaculty("a"))!.bio).toBe("Hello");
    expect(await getFaculty("h")).toBeNull();
  });

  it("only returns testimonials that are published AND have consent", async () => {
    await Testimonial.create({ studentName: "Ok", exam: "PAU CET", year: 2026, quote: "q", isPublished: true, consentRecorded: true });
    await Testimonial.create({ studentName: "NoConsent", exam: "PAU CET", year: 2026, quote: "q", isPublished: true });
    await Testimonial.create({ studentName: "Draft", exam: "PAU CET", year: 2026, quote: "q", consentRecorded: true });
    expect((await listTestimonials()).map((t) => t.studentName)).toEqual(["Ok"]);
  });
});

describe("resources", () => {
  it("filters free resources by type and lists FAQs in order", async () => {
    await FreeResource.create({ type: "notes", title: "N", url: "https://x" });
    await FreeResource.create({ type: "sample_test", title: "S", url: "https://y" });
    await Faq.create({ question: "Q2", answer: "A", order: 2 });
    await Faq.create({ question: "Q1", answer: "A", order: 1 });
    expect((await listFreeResources({ type: "notes" })).map((r) => r.title)).toEqual(["N"]);
    expect(await listFreeResources()).toHaveLength(2);
    expect((await listFaqs()).map((f) => f.question)).toEqual(["Q1", "Q2"]);
  });
});
```

- [ ] **Step 4: Run the test and check that it fails**

Run: `npm test -- tests/integration/content.test.ts`
Expected: FAIL, because the content modules are not found.

- [ ] **Step 5: Implement `lib/content/site-content.ts`**

```ts
import { connectDB } from "@/lib/db/connect";
import { SiteContent } from "@/lib/db/models";
import type { EnquiryPurpose } from "@/lib/enquiries/purposes";

export type Cta = { label: string; href: string };
export type WhyIcon = "faculty" | "live" | "tests" | "practice" | "analysis" | "affordable" | "support" | "material";

export type SiteContentMap = {
  hero: { eyebrow: string; headline: string; description: string; primaryCta: Cta; secondaryCta: Cta; highlights: string[] };
  about: { title: string; intro: string; sections: { title: string; body: string }[] };
  visionMission: { vision: string; mission: string[] };
  whyChoose: { title: string; description: string; items: { icon: WhyIcon; title: string; description: string }[] };
  contact: { phone: string; email: string; address: string; hours: string };
  social: { instagram: string; youtube: string; facebook: string; telegram: string };
  whatsapp: { number: string; messages: Record<EnquiryPurpose, string> };
};
export type SiteContentKey = keyof SiteContentMap;

export const DEFAULT_SITE_CONTENT: SiteContentMap = {
  hero: {
    eyebrow: "Aimers by Armaan Sood",
    headline: "Aim higher. Crack your entrance exam with confidence.",
    description:
      "Live online classes, structured study material and a full online test series for PAU CET, PPMET, university entrance and agriculture competitive examinations.",
    primaryCta: { label: "Explore Courses", href: "/courses" },
    secondaryCta: { label: "Register Now", href: "/register" },
    highlights: ["Live interactive classes", "Chapter-wise & full-length tests", "Instant results & analysis", "1-year course access"],
  },
  about: {
    title: "About Aimers",
    intro:
      "Aimers by Armaan Sood is an online learning platform dedicated to helping students prepare for agriculture and university entrance examinations with clarity, discipline and confidence.",
    sections: [
      { title: "Our educational philosophy", body: "We believe every student can succeed with the right guidance, consistent practice and honest feedback. Concepts come first; shortcuts come after understanding." },
      { title: "Our teaching methodology", body: "Structured live classes, chapter-wise practice, regular tests and performance analysis work together so that students always know what to study next and why." },
      { title: "Affordable, quality education", body: "We keep our courses affordable so that quality preparation is within reach of every serious aspirant, wherever they live." },
    ],
  },
  visionMission: {
    vision: "To become a trusted digital education brand that helps every aspiring student reach the institution of their dreams.",
    mission: [
      "Deliver structured, exam-focused teaching through live online classes.",
      "Provide high-quality practice through an integrated online test series.",
      "Give every student clear, data-driven feedback on their progress.",
      "Keep quality education affordable and accessible.",
    ],
  },
  whyChoose: {
    title: "Why choose Aimers?",
    description: "Everything you need to prepare, practise and improve, in one place.",
    items: [
      { icon: "faculty", title: "Experienced faculty", description: "Learn from qualified teachers who know these examinations inside out." },
      { icon: "live", title: "Live interactive classes", description: "Structured live sessions where you can ask questions in real time." },
      { icon: "tests", title: "Comprehensive test series", description: "Scheduled live tests and full-length mocks in a real exam interface." },
      { icon: "practice", title: "Chapter-wise practice", description: "Targeted practice tests for every subject, chapter and topic." },
      { icon: "analysis", title: "Performance analysis", description: "Instant results with subject- and chapter-wise insights." },
      { icon: "material", title: "Study material", description: "Chapter-wise notes, previous-year papers and revision material." },
      { icon: "affordable", title: "Affordable fees", description: "Quality preparation at a price that respects your family's budget." },
      { icon: "support", title: "Student support", description: "Reach our team on WhatsApp whenever you need help." },
    ],
  },
  contact: { phone: "", email: "", address: "", hours: "Monday to Saturday, 9:00 AM – 7:00 PM" },
  social: { instagram: "", youtube: "", facebook: "", telegram: "" },
  whatsapp: {
    number: "",
    messages: {
      admission: "Hello Aimers, I would like to know about new admissions.",
      course: "Hello Aimers, I have a question about a course.",
      support: "Hello Aimers, I am an existing student and need support.",
      general: "Hello Aimers, I have a general enquiry.",
    },
  },
};

export async function getSiteContent<K extends SiteContentKey>(key: K): Promise<SiteContentMap[K]> {
  await connectDB();
  const doc = await SiteContent.findOne({ key }).lean();
  const defaults = DEFAULT_SITE_CONTENT[key];
  if (!doc || typeof doc.data !== "object" || doc.data === null) return defaults;
  return { ...defaults, ...(doc.data as Partial<SiteContentMap[K]>) };
}
```

- [ ] **Step 6: Implement `lib/content/catalog.ts`**

```ts
import type { Types } from "mongoose";
import { connectDB } from "@/lib/db/connect";
import { Batch, Course, ExamCategory, Faculty, Subject, type CourseDoc, type ExamCategoryDoc } from "@/lib/db/models";
import type { CourseDetail, CourseSummary, ExamCategorySummary } from "./types";
import { toFacultySummary } from "./people";

type Lean<T> = T & { _id: Types.ObjectId };

function toCategorySummary(c: Lean<ExamCategoryDoc>): ExamCategorySummary {
  return { id: c._id.toString(), name: c.name, shortName: c.shortName, slug: c.slug, description: c.description ?? "" };
}

function toCourseSummary(c: Lean<CourseDoc>, cat: Lean<ExamCategoryDoc>): CourseSummary {
  return {
    id: c._id.toString(),
    title: c.title,
    slug: c.slug,
    category: { name: cat.name, shortName: cat.shortName, slug: cat.slug },
    description: c.description ?? "",
    price: c.price,
    mrp: c.mrp ?? null,
    validityDays: c.validityDays ?? 365,
    durationText: c.durationText ?? "",
    thumbnail: c.thumbnail ?? null,
    isFree: c.isFree ?? false,
  };
}

async function publishedCategories(): Promise<Lean<ExamCategoryDoc>[]> {
  await connectDB();
  return ExamCategory.find({ isPublished: true }).sort({ order: 1, name: 1 }).lean<Lean<ExamCategoryDoc>[]>();
}

export async function listExamCategories(): Promise<ExamCategorySummary[]> {
  return (await publishedCategories()).map(toCategorySummary);
}

export async function getExamCategory(slug: string): Promise<ExamCategorySummary | null> {
  await connectDB();
  const c = await ExamCategory.findOne({ slug, isPublished: true }).lean<Lean<ExamCategoryDoc>>();
  return c ? toCategorySummary(c) : null;
}

export async function listCourses(opts: { categorySlug?: string } = {}): Promise<CourseSummary[]> {
  const cats = await publishedCategories();
  const scoped = opts.categorySlug ? cats.filter((c) => c.slug === opts.categorySlug) : cats;
  if (scoped.length === 0) return [];
  const byId = new Map(scoped.map((c) => [c._id.toString(), c]));
  const courses = await Course.find({ isPublished: true, examCategory: { $in: scoped.map((c) => c._id) } })
    .sort({ order: 1, title: 1 })
    .lean<Lean<CourseDoc>[]>();
  return courses.map((c) => toCourseSummary(c, byId.get(c.examCategory.toString())!));
}

export async function getCourse(slug: string): Promise<CourseDetail | null> {
  await connectDB();
  const c = await Course.findOne({ slug, isPublished: true }).lean<Lean<CourseDoc>>();
  if (!c) return null;
  const cat = await ExamCategory.findOne({ _id: c.examCategory, isPublished: true }).lean<Lean<ExamCategoryDoc>>();
  if (!cat) return null;

  const [subjects, faculty, batches] = await Promise.all([
    Subject.find({ _id: { $in: c.subjects ?? [] } }).sort({ name: 1 }).lean(),
    Faculty.find({ _id: { $in: c.faculty ?? [] }, isPublished: true }).sort({ order: 1, name: 1 }).lean(),
    Batch.find({ course: c._id, isOpenForEnrolment: true }).sort({ startDate: 1 }).lean(),
  ]);

  return {
    ...toCourseSummary(c, cat),
    highlights: [...(c.highlights ?? [])],
    syllabus: (c.syllabus ?? []).map((s) => ({ title: s.title, items: [...(s.items ?? [])] })),
    subjects: subjects.map((s) => s.name),
    faculty: faculty.map(toFacultySummary),
    openBatches: batches.map((b) => ({
      id: b._id.toString(),
      name: b.name,
      startDate: b.startDate.toISOString(),
      endDate: b.endDate ? b.endDate.toISOString() : null,
    })),
  };
}
```

- [ ] **Step 7: Implement `lib/content/people.ts`**

```ts
import type { Types } from "mongoose";
import { connectDB } from "@/lib/db/connect";
import { Faculty, Testimonial, type FacultyDoc } from "@/lib/db/models";
import type { FacultyProfile, FacultySummary, TestimonialItem } from "./types";

type Lean<T> = T & { _id: Types.ObjectId };

export function toFacultySummary(f: Lean<FacultyDoc>): FacultySummary {
  return {
    id: f._id.toString(),
    name: f.name,
    slug: f.slug,
    photo: f.photo ?? null,
    title: f.title ?? "",
    qualifications: f.qualifications ?? "",
    specialisation: f.specialisation ?? "",
    subjectsAtAimers: [...(f.subjectsAtAimers ?? [])],
  };
}

export async function listFaculty(): Promise<FacultySummary[]> {
  await connectDB();
  const rows = await Faculty.find({ isPublished: true }).sort({ order: 1, name: 1 }).lean<Lean<FacultyDoc>[]>();
  return rows.map(toFacultySummary);
}

export async function getFaculty(slug: string): Promise<FacultyProfile | null> {
  await connectDB();
  const f = await Faculty.findOne({ slug, isPublished: true }).lean<Lean<FacultyDoc>>();
  if (!f) return null;
  return {
    ...toFacultySummary(f),
    university: f.university ?? "",
    background: f.background ?? "",
    bio: f.bio ?? "",
    experience: f.experience ?? "",
  };
}

export async function listTestimonials(opts: { limit?: number } = {}): Promise<TestimonialItem[]> {
  await connectDB();
  let q = Testimonial.find({ isPublished: true, consentRecorded: true }).sort({ order: 1, year: -1 });
  if (opts.limit) q = q.limit(opts.limit);
  const rows = await q.lean();
  return rows.map((t) => ({
    id: t._id.toString(),
    studentName: t.studentName,
    photo: t.photo ?? null,
    exam: t.exam,
    year: t.year,
    achievement: t.achievement ?? "",
    quote: t.quote,
  }));
}
```

- [ ] **Step 8: Implement `lib/content/resources.ts`**

```ts
import { connectDB } from "@/lib/db/connect";
import { Faq, FreeResource } from "@/lib/db/models";
import type { FaqItem, FreeResourceItem, FreeResourceType } from "./types";

export async function listFreeResources(opts: { type?: FreeResourceType } = {}): Promise<FreeResourceItem[]> {
  await connectDB();
  const filter = opts.type ? { isPublished: true, type: opts.type } : { isPublished: true };
  const rows = await FreeResource.find(filter).sort({ order: 1, createdAt: -1 }).lean();
  return rows.map((r) => ({
    id: r._id.toString(),
    type: r.type as FreeResourceType,
    title: r.title,
    description: r.description ?? "",
    url: r.url,
  }));
}

export async function listFaqs(): Promise<FaqItem[]> {
  await connectDB();
  const rows = await Faq.find({ isPublished: true }).sort({ order: 1, question: 1 }).lean();
  return rows.map((f) => ({ id: f._id.toString(), question: f.question, answer: f.answer, category: f.category ?? "General" }));
}
```

- [ ] **Step 9: Run the tests and check that they pass**

Run: `npm test -- tests/integration/content.test.ts`
Expected: PASS (9 tests). If `tsc` complains about the `.lean<...>()` generics, keep the runtime code and loosen only the generic argument. The tests are the contract.

- [ ] **Step 10: Typecheck and commit**

```bash
npm run typecheck
git add -A
git commit -m "feat: add content layer for site content, catalog, people and resources"
```

---

### Task 5: Seed script (placeholder content, idempotent, non-destructive)

**Files:**
- Create: `lib/seed/seed-data.ts`, `lib/seed/seed.ts`, `scripts/seed.ts`, `tests/integration/seed.test.ts`

**Interfaces:**
- Consumes: the models, and `DEFAULT_SITE_CONTENT` from Task 4.
- Produces:
  - `seed(options?: SeedOptions): Promise<SeedSummary>`. It assumes a connection already exists.
  - `type SeedOptions = { whatsappNumber?: string; contactPhone?: string; contactEmail?: string }`
  - `type SeedSummary = { categories: number; subjects: number; faculty: number; courses: number; batches: number; faqs: number; siteContent: number }`
  - Seeded slugs (used by e2e tests):
    - categories: `pau-cet`, `ppmet`, `university-entrance`, `agriculture-exams`
    - courses: `pau-cet-complete-course-2027`, `pau-cet-crash-course-2027`, `ppmet-complete-course-2027`, `university-entrance-foundation-2027`, `agriculture-exams-complete-course-2027`
    - faculty: `armaan-sood`

- [ ] **Step 1: Write the failing test**

`tests/integration/seed.test.ts`:

```ts
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Batch, Course, ExamCategory, SiteContent, Testimonial } from "@/lib/db/models";
import { seed } from "@/lib/seed/seed";
import { getSiteContent } from "@/lib/content/site-content";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

describe("seed", () => {
  it("creates the four exam categories, courses with open batches, FAQs and site content", async () => {
    const summary = await seed();
    expect(summary.categories).toBe(4);
    expect(summary.courses).toBe(5);
    expect((await ExamCategory.find().lean()).map((c) => c.slug).sort()).toEqual(
      ["agriculture-exams", "pau-cet", "ppmet", "university-entrance"],
    );
    expect(await Batch.countDocuments({ isOpenForEnrolment: true })).toBe(5);
    expect(summary.faqs).toBeGreaterThanOrEqual(6);
    expect(summary.siteContent).toBe(7);
  });

  it("never creates testimonials (no fabricated social proof)", async () => {
    await seed();
    expect(await Testimonial.countDocuments()).toBe(0);
  });

  it("is idempotent", async () => {
    await seed();
    const again = await seed();
    expect(again.courses).toBe(5);
    expect(await Course.countDocuments()).toBe(5);
    expect(await Batch.countDocuments()).toBe(5);
  });

  it("does not overwrite content edited after seeding", async () => {
    await seed();
    await SiteContent.updateOne({ key: "hero" }, { $set: { "data.headline": "Edited by admin" } });
    await Course.updateOne({ slug: "ppmet-complete-course-2027" }, { $set: { price: 1234 } });
    await seed();
    expect((await getSiteContent("hero")).headline).toBe("Edited by admin");
    expect((await Course.findOne({ slug: "ppmet-complete-course-2027" }).lean())!.price).toBe(1234);
  });

  it("applies contact and WhatsApp options on first creation", async () => {
    await seed({ whatsappNumber: "919876543210", contactPhone: "+91 98765 43210", contactEmail: "hello@example.com" });
    expect((await getSiteContent("whatsapp")).number).toBe("919876543210");
    expect((await getSiteContent("contact")).email).toBe("hello@example.com");
  });
});
```

- [ ] **Step 2: Run the test and check that it fails**

Run: `npm test -- tests/integration/seed.test.ts`
Expected: FAIL, because `@/lib/seed/seed` is not found.

- [ ] **Step 3: Create `lib/seed/seed-data.ts`**

```ts
// Placeholder content for development and first launch. Prices, descriptions and
// batch dates are PLACEHOLDERS for the client to replace from the admin panel.
// Never add testimonials, results or invented faculty here.

export const SEED_CATEGORIES = [
  { slug: "pau-cet", name: "PAU CET", shortName: "PAU CET", order: 1,
    description: "Preparation for the Punjab Agricultural University Common Entrance Test." },
  { slug: "ppmet", name: "PPMET", shortName: "PPMET", order: 2,
    description: "Preparation for the Punjab Pre-Medical Entrance Test and related examinations." },
  { slug: "university-entrance", name: "Other University Entrance Examinations", shortName: "University Entrance", order: 3,
    description: "Preparation for entrance examinations of other universities and institutions." },
  { slug: "agriculture-exams", name: "Agriculture Competitive Examinations", shortName: "Agriculture Exams", order: 4,
    description: "Preparation for competitive examinations in the agriculture sector." },
] as const;

export const SEED_SUBJECTS = [
  { name: "Physics", categories: ["pau-cet", "ppmet", "university-entrance"] },
  { name: "Chemistry", categories: ["pau-cet", "ppmet", "university-entrance"] },
  { name: "Biology", categories: ["pau-cet", "ppmet", "university-entrance"] },
  { name: "Mathematics", categories: ["pau-cet", "university-entrance"] },
  { name: "Agriculture", categories: ["pau-cet", "agriculture-exams"] },
  { name: "English", categories: ["university-entrance", "agriculture-exams"] },
  { name: "General Knowledge", categories: ["agriculture-exams"] },
] as const;

export const SEED_FACULTY = [
  {
    slug: "armaan-sood",
    name: "Armaan Sood",
    title: "Founder, Aimers",
    specialisation: "",
    subjectsAtAimers: [] as string[],
    bio: "Founder of Aimers by Armaan Sood. Full profile to be added by the admin.",
    order: 1,
  },
];

type SeedCourse = {
  slug: string;
  title: string;
  category: (typeof SEED_CATEGORIES)[number]["slug"];
  description: string;
  highlights: string[];
  subjects: string[];
  price: number;
  mrp: number | null;
  durationText: string;
  order: number;
  batch: { name: string; startDate: string };
};

const commonHighlights = [
  "Live interactive classes on Google Meet",
  "Chapter-wise and full-length online tests",
  "Instant results with performance analysis",
  "Downloadable study material",
];

export const SEED_COURSES: SeedCourse[] = [
  {
    slug: "pau-cet-complete-course-2027", title: "PAU CET Complete Course 2027", category: "pau-cet",
    description: "Complete preparation for PAU CET 2027 covering the full syllabus with live classes, notes and tests.",
    highlights: commonHighlights, subjects: ["Physics", "Chemistry", "Biology", "Mathematics", "Agriculture"],
    price: 9999, mrp: 14999, durationText: "10 months", order: 1,
    batch: { name: "PAU CET 2027 — Batch A", startDate: "2027-01-15T03:30:00.000Z" },
  },
  {
    slug: "pau-cet-crash-course-2027", title: "PAU CET Crash Course 2027", category: "pau-cet",
    description: "Fast-paced revision of the most important topics with intensive test practice before PAU CET 2027.",
    highlights: commonHighlights, subjects: ["Physics", "Chemistry", "Biology", "Agriculture"],
    price: 3999, mrp: 5999, durationText: "2 months", order: 2,
    batch: { name: "PAU CET 2027 — Crash Batch", startDate: "2027-03-01T03:30:00.000Z" },
  },
  {
    slug: "ppmet-complete-course-2027", title: "PPMET Complete Course 2027", category: "ppmet",
    description: "Structured preparation for PPMET 2027 with subject-wise live classes and a full test series.",
    highlights: commonHighlights, subjects: ["Physics", "Chemistry", "Biology"],
    price: 9999, mrp: 14999, durationText: "10 months", order: 1,
    batch: { name: "PPMET 2027 — Batch A", startDate: "2027-01-20T03:30:00.000Z" },
  },
  {
    slug: "university-entrance-foundation-2027", title: "University Entrance Foundation Course 2027", category: "university-entrance",
    description: "Strong foundations for university entrance examinations with concept-focused classes and practice.",
    highlights: commonHighlights, subjects: ["Physics", "Chemistry", "Biology", "Mathematics", "English"],
    price: 7999, mrp: 11999, durationText: "8 months", order: 1,
    batch: { name: "University Entrance 2027 — Batch A", startDate: "2027-02-01T03:30:00.000Z" },
  },
  {
    slug: "agriculture-exams-complete-course-2027", title: "Agriculture Competitive Exams Complete Course 2027", category: "agriculture-exams",
    description: "Comprehensive preparation for agriculture competitive examinations including agriculture, English and general knowledge.",
    highlights: commonHighlights, subjects: ["Agriculture", "English", "General Knowledge"],
    price: 8999, mrp: 12999, durationText: "9 months", order: 1,
    batch: { name: "Agriculture Exams 2027 — Batch A", startDate: "2027-02-10T03:30:00.000Z" },
  },
];

export const SEED_FAQS = [
  { category: "Admissions", order: 1, question: "How do I enrol in a course?",
    answer: "Create a free account, open the course you want, choose a batch and pay online through Razorpay. Your course is activated automatically as soon as the payment is confirmed." },
  { category: "Admissions", order: 2, question: "Can I pay by bank transfer instead of online?",
    answer: "Yes. Contact our team on WhatsApp for bank details. Once we verify your payment, we will activate your course manually." },
  { category: "Courses", order: 3, question: "How long can I access my course?",
    answer: "Courses are valid for one year from the date of activation unless a different validity is mentioned on the course page." },
  { category: "Classes", order: 4, question: "How are live classes conducted?",
    answer: "Live classes are held on Google Meet. Enrolled students see the class schedule and a Join button on their dashboard shortly before each class starts." },
  { category: "Tests", order: 5, question: "How do online tests work?",
    answer: "Tests are taken directly on the Aimers website in a real exam-style interface with a timer, question palette and mark-for-review. Your score is shown immediately after you submit." },
  { category: "Payments", order: 6, question: "Will I receive a receipt for my payment?",
    answer: "Yes. A receipt is available in the Payment History section of your dashboard for every successful payment." },
  { category: "Support", order: 7, question: "How do I contact the Aimers team?",
    answer: "Use the WhatsApp button on any page, or send us an enquiry from the Contact page. We usually reply within one working day." },
];
```

- [ ] **Step 4: Implement `lib/seed/seed.ts`**

```ts
import { Batch, Course, ExamCategory, Faculty, Faq, SiteContent, Subject } from "@/lib/db/models";
import { DEFAULT_SITE_CONTENT, type SiteContentKey } from "@/lib/content/site-content";
import { SEED_CATEGORIES, SEED_COURSES, SEED_FACULTY, SEED_FAQS, SEED_SUBJECTS } from "./seed-data";

export type SeedOptions = { whatsappNumber?: string; contactPhone?: string; contactEmail?: string };
export type SeedSummary = {
  categories: number; subjects: number; faculty: number; courses: number; batches: number; faqs: number; siteContent: number;
};

/** Inserts placeholder content that is missing. Never modifies existing documents. Assumes connectDB() was called. */
export async function seed(options: SeedOptions = {}): Promise<SeedSummary> {
  for (const c of SEED_CATEGORIES) {
    await ExamCategory.updateOne({ slug: c.slug }, { $setOnInsert: { ...c, isPublished: true } }, { upsert: true });
  }
  const categories = await ExamCategory.find({ slug: { $in: SEED_CATEGORIES.map((c) => c.slug) } }).lean();
  const catId = new Map(categories.map((c) => [c.slug, c._id]));

  for (const s of SEED_SUBJECTS) {
    await Subject.updateOne(
      { name: s.name },
      { $setOnInsert: { name: s.name, examCategories: s.categories.map((slug) => catId.get(slug)!) } },
      { upsert: true },
    );
  }
  const subjects = await Subject.find().lean();
  const subjectId = new Map(subjects.map((s) => [s.name, s._id]));

  for (const f of SEED_FACULTY) {
    await Faculty.updateOne({ slug: f.slug }, { $setOnInsert: { ...f, isPublished: true } }, { upsert: true });
  }
  const founder = await Faculty.findOne({ slug: "armaan-sood" }).lean();

  for (const c of SEED_COURSES) {
    const { batch, category, subjects: subjectNames, ...fields } = c;
    await Course.updateOne(
      { slug: c.slug },
      {
        $setOnInsert: {
          ...fields,
          examCategory: catId.get(category)!,
          subjects: subjectNames.map((n) => subjectId.get(n)!),
          faculty: founder ? [founder._id] : [],
          syllabus: subjectNames.map((n) => ({ title: n, items: ["Detailed chapter list to be added by the admin"] })),
          validityDays: 365,
          isPublished: true,
          isFree: false,
        },
      },
      { upsert: true },
    );
    const course = await Course.findOne({ slug: c.slug }).lean();
    await Batch.updateOne(
      { course: course!._id, name: batch.name },
      { $setOnInsert: { course: course!._id, name: batch.name, startDate: new Date(batch.startDate), isOpenForEnrolment: true } },
      { upsert: true },
    );
  }

  for (const q of SEED_FAQS) {
    await Faq.updateOne({ question: q.question }, { $setOnInsert: { ...q, isPublished: true } }, { upsert: true });
  }

  const siteData: { [K in SiteContentKey]: unknown } = {
    ...DEFAULT_SITE_CONTENT,
    contact: {
      ...DEFAULT_SITE_CONTENT.contact,
      phone: options.contactPhone ?? DEFAULT_SITE_CONTENT.contact.phone,
      email: options.contactEmail ?? DEFAULT_SITE_CONTENT.contact.email,
    },
    whatsapp: { ...DEFAULT_SITE_CONTENT.whatsapp, number: options.whatsappNumber ?? DEFAULT_SITE_CONTENT.whatsapp.number },
  };
  for (const [key, data] of Object.entries(siteData)) {
    await SiteContent.updateOne({ key }, { $setOnInsert: { key, data } }, { upsert: true });
  }

  const [nCategories, nSubjects, nFaculty, nCourses, nBatches, nFaqs, nSite] = await Promise.all([
    ExamCategory.countDocuments(), Subject.countDocuments(), Faculty.countDocuments(), Course.countDocuments(),
    Batch.countDocuments(), Faq.countDocuments(), SiteContent.countDocuments(),
  ]);
  return { categories: nCategories, subjects: nSubjects, faculty: nFaculty, courses: nCourses, batches: nBatches, faqs: nFaqs, siteContent: nSite };
}
```

- [ ] **Step 5: Run the test and check that it passes**

Run: `npm test -- tests/integration/seed.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 6: Create the CLI wrapper `scripts/seed.ts`**

```ts
import { connectDB, disconnectDB } from "@/lib/db/connect";
import { seed } from "@/lib/seed/seed";

async function main() {
  await connectDB();
  const summary = await seed({
    whatsappNumber: process.env.SEED_WHATSAPP_NUMBER || undefined,
    contactPhone: process.env.SEED_CONTACT_PHONE || undefined,
    contactEmail: process.env.SEED_CONTACT_EMAIL || undefined,
  });
  console.log("Seed complete:", summary);
  await disconnectDB();
}

main().catch(async (err) => {
  console.error(err);
  await disconnectDB();
  process.exit(1);
});
```

- [ ] **Step 7: Commit**

```bash
npm run typecheck
git add -A
git commit -m "feat: add idempotent, non-destructive seed with placeholder catalog and FAQs"
```

(If `.env.local` has a development Atlas URI, run `npm run seed` now to fill the dev database.)

---

### Task 6: SEO and WhatsApp helpers

**Files:**
- Create: `lib/seo.ts`, `lib/whatsapp.ts`, `components/seo/json-ld.tsx`, `tests/unit/seo.test.ts`, `tests/unit/whatsapp.test.ts`

**Interfaces:**
- Produces:
  - `getSiteUrl(): string` (no trailing slash) and `absoluteUrl(path: string): string`
  - `buildMetadata(opts: { title?: string; description?: string; path: string; noIndex?: boolean }): Metadata`
  - `organizationJsonLd(): object`, `courseJsonLd(c: { title; description; slug; price; isFree }): object`, `faqJsonLd(items: { question; answer }[]): object`
  - `SITE_NAME = "Aimers by Armaan Sood"`
  - `normalizeIndianNumber(input: string): string`, which returns digits with country code `91`, or `""` if the number is invalid
  - `buildWhatsAppLink(number: string, message: string): string`
  - `<JsonLd data={object} />`

- [ ] **Step 1: Write the failing tests**

`tests/unit/whatsapp.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { buildWhatsAppLink, normalizeIndianNumber } from "@/lib/whatsapp";

describe("normalizeIndianNumber", () => {
  it("adds 91 to a 10-digit mobile and strips formatting", () => {
    expect(normalizeIndianNumber("98765 43210")).toBe("919876543210");
    expect(normalizeIndianNumber("+91-98765-43210")).toBe("919876543210");
    expect(normalizeIndianNumber("919876543210")).toBe("919876543210");
    expect(normalizeIndianNumber("098765 43210")).toBe("919876543210");
  });
  it("returns empty string for invalid input", () => {
    expect(normalizeIndianNumber("")).toBe("");
    expect(normalizeIndianNumber("12345")).toBe("");
  });
});

describe("buildWhatsAppLink", () => {
  it("builds a wa.me link with an encoded message", () => {
    expect(buildWhatsAppLink("98765 43210", "Hi & hello?")).toBe("https://wa.me/919876543210?text=Hi%20%26%20hello%3F");
  });
});
```

`tests/unit/seo.test.ts`:

```ts
import { afterEach, describe, expect, it } from "vitest";
import { absoluteUrl, buildMetadata, courseJsonLd, faqJsonLd } from "@/lib/seo";

const original = process.env.NEXT_PUBLIC_SITE_URL;
afterEach(() => { process.env.NEXT_PUBLIC_SITE_URL = original; });

describe("seo", () => {
  it("builds absolute URLs without double slashes", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://aimers.in/";
    expect(absoluteUrl("/courses")).toBe("https://aimers.in/courses");
    expect(absoluteUrl("faq")).toBe("https://aimers.in/faq");
  });

  it("builds page metadata with brand suffix and canonical", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://aimers.in";
    const m = buildMetadata({ title: "Courses", description: "All courses", path: "/courses" });
    expect(m.title).toEqual({ absolute: "Courses | Aimers by Armaan Sood" });
    expect(m.alternates?.canonical).toBe("https://aimers.in/courses");
    expect(m.robots).toBeUndefined();
    expect(buildMetadata({ path: "/x", noIndex: true }).robots).toEqual({ index: false, follow: false });
  });

  it("builds Course and FAQPage structured data", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://aimers.in";
    type CourseLd = { "@type": string; offers: { price: number; priceCurrency: string } };
    type FaqLd = { mainEntity: { acceptedAnswer: { text: string } }[] };
    const c = courseJsonLd({ title: "T", description: "D", slug: "t", price: 4999, isFree: false }) as CourseLd;
    expect(c["@type"]).toBe("Course");
    expect(c.offers.price).toBe(4999);
    expect(c.offers.priceCurrency).toBe("INR");
    const f = faqJsonLd([{ question: "Q", answer: "A" }]) as FaqLd;
    expect(f.mainEntity[0].acceptedAnswer.text).toBe("A");
  });
});
```

- [ ] **Step 2: Run the tests and check that they fail**

Run: `npm test -- tests/unit/whatsapp.test.ts tests/unit/seo.test.ts`
Expected: FAIL, because the modules are not found.

- [ ] **Step 3: Implement `lib/whatsapp.ts`**

```ts
export function normalizeIndianNumber(input: string): string {
  let digits = input.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return digits;
  return "";
}

export function buildWhatsAppLink(number: string, message: string): string {
  return `https://wa.me/${normalizeIndianNumber(number)}?text=${encodeURIComponent(message)}`;
}
```

- [ ] **Step 4: Implement `lib/seo.ts`**

```ts
import type { Metadata } from "next";

export const SITE_NAME = "Aimers by Armaan Sood";
const DEFAULT_TITLE = `${SITE_NAME} — Online Coaching for PAU CET, PPMET & Agriculture Exams`;
const DEFAULT_DESCRIPTION =
  "Live online classes, study material and an integrated online test series for PAU CET, PPMET, university entrance and agriculture competitive examinations.";

export function getSiteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
}

export function absoluteUrl(path: string): string {
  return `${getSiteUrl()}${path.startsWith("/") ? path : `/${path}`}`;
}

export function buildMetadata(opts: { title?: string; description?: string; path: string; noIndex?: boolean }): Metadata {
  const title = opts.title ? `${opts.title} | ${SITE_NAME}` : DEFAULT_TITLE;
  const description = opts.description || DEFAULT_DESCRIPTION;
  const url = absoluteUrl(opts.path);
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, siteName: SITE_NAME, locale: "en_IN", type: "website" },
    twitter: { card: "summary_large_image", title, description },
    robots: opts.noIndex ? { index: false, follow: false } : undefined,
  };
}

export function organizationJsonLd(): object {
  return {
    "@context": "https://schema.org",
    "@type": "EducationalOrganization",
    name: SITE_NAME,
    url: getSiteUrl(),
    logo: absoluteUrl("/brand/logo.svg"),
  };
}

export function courseJsonLd(c: { title: string; description: string; slug: string; price: number; isFree: boolean }): object {
  return {
    "@context": "https://schema.org",
    "@type": "Course",
    name: c.title,
    description: c.description,
    url: absoluteUrl(`/courses/${c.slug}`),
    provider: { "@type": "EducationalOrganization", name: SITE_NAME, sameAs: getSiteUrl() },
    offers: { "@type": "Offer", category: c.isFree ? "Free" : "Paid", price: c.isFree ? 0 : c.price, priceCurrency: "INR" },
  };
}

export function faqJsonLd(items: { question: string; answer: string }[]): object {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((i) => ({ "@type": "Question", name: i.question, acceptedAnswer: { "@type": "Answer", text: i.answer } })),
  };
}
```

- [ ] **Step 5: Create `components/seo/json-ld.tsx`**

```tsx
export function JsonLd({ data }: { data: object }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}
```

- [ ] **Step 6: Run the tests and check that they pass**

Run: `npm test -- tests/unit/whatsapp.test.ts tests/unit/seo.test.ts`
Expected: PASS (6 tests).

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat: add SEO metadata/JSON-LD helpers and WhatsApp link builder"
```

---

### Task 7: Public layout (header, footer, WhatsApp button), placeholder auth pages and e2e harness

**Files:**
- Create:
  - `app/(public)/layout.tsx`, `app/(public)/login/page.tsx`, `app/(public)/register/page.tsx`, `app/not-found.tsx`
  - `components/brand/{header,footer,whatsapp-button}.tsx`
  - `scripts/e2e-server.ts`, `playwright.config.ts`
  - `tests/e2e/routes.ts`, `tests/e2e/smoke.spec.ts`, `tests/e2e/layout.spec.ts`

**Interfaces:**
- Consumes:
  - `getSiteContent`, `listExamCategories`
  - `Logo`, `Container`, `ButtonLink`, `PageHero`
  - `buildWhatsAppLink`, `ENQUIRY_PURPOSES`, `ENQUIRY_PURPOSE_LABELS`
  - `seed`, `connectDB`, `disconnectDB`, `buildMetadata`
- Produces:
  - `NAV_ITEMS` (exported from `header.tsx`)
  - `<WhatsAppButton number messages />`
  - `SMOKE_ROUTES: { path: string; heading: RegExp }[]` in `tests/e2e/routes.ts`. **Later tasks append to this list.**
  - e2e server on port 3100, with a seeded in-memory database and WhatsApp number `919876543210`

- [ ] **Step 1: Create the e2e harness**

`scripts/e2e-server.ts`:

```ts
import { spawn } from "node:child_process";
import { MongoMemoryServer } from "mongodb-memory-server";
import { connectDB, disconnectDB } from "@/lib/db/connect";
import { seed } from "@/lib/seed/seed";

async function main() {
  const mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri("aimers-e2e");
  await connectDB(uri);
  await seed({ whatsappNumber: "919876543210", contactPhone: "+91 98765 43210", contactEmail: "hello@example.com" });
  await disconnectDB();

  const child = spawn("npx", ["next", "dev", "--port", "3100"], {
    stdio: "inherit",
    env: { ...process.env, MONGODB_URI: uri, NEXT_PUBLIC_SITE_URL: "http://localhost:3100" },
  });

  const shutdown = async (code = 0) => {
    child.kill("SIGTERM");
    await mongod.stop();
    process.exit(code);
  };
  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());
  child.on("exit", (code) => void shutdown(code ?? 0));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
```

`playwright.config.ts`:

```ts
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  workers: 2,
  use: { baseURL: "http://localhost:3100", trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: "node --import tsx scripts/e2e-server.ts",
    url: "http://localhost:3100/login",
    timeout: 240_000,
    reuseExistingServer: !process.env.CI,
  },
});
```

`tests/e2e/routes.ts`:

```ts
/** Every public route with the text its <h1> must contain. Each page task appends its routes. */
export const SMOKE_ROUTES: { path: string; heading: RegExp }[] = [
  { path: "/login", heading: /student login/i },
  { path: "/register", heading: /register/i },
];
```

`tests/e2e/smoke.spec.ts`:

```ts
import { expect, test } from "@playwright/test";
import { SMOKE_ROUTES } from "./routes";

for (const route of SMOKE_ROUTES) {
  test(`${route.path} renders with its heading`, async ({ page }) => {
    const res = await page.goto(route.path);
    expect(res?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(route.heading);
  });
}

test("unknown pages return 404", async ({ page }) => {
  const res = await page.goto("/this-page-does-not-exist");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/page not found/i);
});
```

`tests/e2e/layout.spec.ts`:

```ts
import { expect, test } from "@playwright/test";

test("header navigation reaches every main section", async ({ page, isMobile }) => {
  await page.goto("/login");
  if (isMobile) await page.getByRole("button", { name: /open menu/i }).click();
  const nav = page.getByRole("navigation", { name: /main/i });
  for (const label of ["Home", "About Us", "Courses", "Test Series", "Study Material", "Faculty", "Results", "Contact Us"]) {
    await expect(nav.getByRole("link", { name: label, exact: true })).toBeVisible();
  }
  await expect(page.getByRole("link", { name: /student login/i }).first()).toBeVisible();
  await expect(page.getByRole("link", { name: /register now/i }).first()).toBeVisible();
});

test("WhatsApp button offers four enquiry purposes with wa.me links", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: /chat on whatsapp/i }).click();
  const menu = page.getByRole("menu", { name: /whatsapp/i });
  for (const label of ["New admission", "Course enquiry", "Existing student support", "General enquiry"]) {
    const link = menu.getByRole("menuitem", { name: label });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute("href", /^https:\/\/wa\.me\/919876543210\?text=/);
  }
});

test("footer shows legal links", async ({ page }) => {
  await page.goto("/login");
  const footer = page.getByRole("contentinfo");
  for (const label of ["Privacy Policy", "Terms & Conditions", "Refund Policy"]) {
    await expect(footer.getByRole("link", { name: label })).toBeVisible();
  }
});
```

- [ ] **Step 2: Run the e2e tests and check that they fail**

Run: `npm run test:e2e`
Expected: FAIL. `/login` returns 404 and the header and WhatsApp button don't exist yet.

- [ ] **Step 3: Create `components/brand/header.tsx`**

```tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu, X } from "lucide-react";
import { Logo } from "./logo";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { cn } from "@/lib/utils";

export const NAV_ITEMS = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About Us" },
  { href: "/courses", label: "Courses" },
  { href: "/test-series", label: "Test Series" },
  { href: "/study-material", label: "Study Material" },
  { href: "/faculty", label: "Faculty" },
  { href: "/results", label: "Results" },
  { href: "/contact", label: "Contact Us" },
] as const;

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export function Header() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <header className="sticky top-0 z-40 border-b border-navy-100 bg-white/95 backdrop-blur">
      <Container className="flex h-16 items-center justify-between gap-4">
        <Logo />
        <nav aria-label="Main" className="hidden items-center gap-1 xl:flex">
          {NAV_ITEMS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "rounded-md px-3 py-2 text-sm font-medium text-slate-700 hover:bg-navy-50 hover:text-navy-900",
                isActive(pathname, item.href) && "text-navy-900 underline decoration-gold-500 decoration-2 underline-offset-8",
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="hidden items-center gap-2 xl:flex">
          <ButtonLink href="/login" variant="ghost" size="sm">Student Login</ButtonLink>
          <ButtonLink href="/register" size="sm">Register Now</ButtonLink>
        </div>
        <button
          type="button"
          className="inline-flex h-10 w-10 items-center justify-center rounded-md text-navy-900 hover:bg-navy-50 xl:hidden"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          aria-controls="mobile-nav"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </Container>

      {open && (
        <div id="mobile-nav" className="border-t border-navy-100 bg-white xl:hidden">
          <Container className="py-4">
            <nav aria-label="Main" className="flex flex-col">
              {NAV_ITEMS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={close}
                  className={cn(
                    "rounded-md px-3 py-3 text-base font-medium text-slate-700 hover:bg-navy-50",
                    isActive(pathname, item.href) && "bg-navy-50 text-navy-900",
                  )}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <ButtonLink href="/login" variant="outline" onClick={close}>Student Login</ButtonLink>
              <ButtonLink href="/register" onClick={close}>Register Now</ButtonLink>
            </div>
          </Container>
        </div>
      )}
    </header>
  );
}
```

- [ ] **Step 4: Create `components/brand/whatsapp-button.tsx`**

```tsx
"use client";

import { useEffect, useRef, useState } from "react";
import { MessageCircle, X } from "lucide-react";
import { buildWhatsAppLink } from "@/lib/whatsapp";
import { ENQUIRY_PURPOSES, ENQUIRY_PURPOSE_LABELS, type EnquiryPurpose } from "@/lib/enquiries/purposes";

type Props = { number: string; messages: Record<EnquiryPurpose, string> };

export function WhatsAppButton({ number, messages }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onClick = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  return (
    <div ref={ref} className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
      {open && (
        <div role="menu" aria-label="WhatsApp enquiry" className="w-64 overflow-hidden rounded-2xl bg-white shadow-xl ring-1 ring-navy-100">
          <p className="bg-[#075E54] px-4 py-3 text-sm font-semibold text-white">How can we help you?</p>
          {ENQUIRY_PURPOSES.map((p) => (
            <a
              key={p}
              role="menuitem"
              href={buildWhatsAppLink(number, messages[p])}
              target="_blank"
              rel="noopener noreferrer"
              className="block border-t border-navy-50 px-4 py-3 text-sm font-medium text-navy-900 hover:bg-navy-50"
            >
              {ENQUIRY_PURPOSE_LABELS[p]}
            </a>
          ))}
        </div>
      )}
      <button
        type="button"
        aria-label={open ? "Close WhatsApp menu" : "Chat on WhatsApp"}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((v) => !v)}
        className="flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg transition hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366]"
      >
        {open ? <X className="h-6 w-6" /> : <MessageCircle className="h-7 w-7" />}
      </button>
    </div>
  );
}
```

- [ ] **Step 5: Create `components/brand/footer.tsx`**

```tsx
import Link from "next/link";
import { Mail, MapPin, Phone } from "lucide-react";
import { Logo } from "./logo";
import { Container } from "@/components/ui/container";
import type { ExamCategorySummary } from "@/lib/content/types";
import type { SiteContentMap } from "@/lib/content/site-content";

type Props = {
  categories: ExamCategorySummary[];
  contact: SiteContentMap["contact"];
  social: SiteContentMap["social"];
};

const QUICK_LINKS = [
  { href: "/about", label: "About Us" },
  { href: "/courses", label: "All Courses" },
  { href: "/free-resources", label: "Free Resources" },
  { href: "/faculty", label: "Faculty" },
  { href: "/results", label: "Results" },
  { href: "/faq", label: "FAQ" },
  { href: "/contact", label: "Contact Us" },
];

const LEGAL_LINKS = [
  { href: "/privacy", label: "Privacy Policy" },
  { href: "/terms", label: "Terms & Conditions" },
  { href: "/refund-policy", label: "Refund Policy" },
];

export function Footer({ categories, contact, social }: Props) {
  const socials = (
    [
      ["Instagram", social.instagram],
      ["YouTube", social.youtube],
      ["Facebook", social.facebook],
      ["Telegram", social.telegram],
    ] as const
  ).filter(([, url]) => url);

  return (
    <footer className="bg-navy-950 text-navy-100">
      <Container className="grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <Logo variant="light" />
          <p className="mt-4 text-sm leading-relaxed text-navy-200">
            Online coaching for PAU CET, PPMET, university entrance and agriculture competitive examinations.
          </p>
          {socials.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-3 text-sm">
              {socials.map(([label, url]) => (
                <li key={label}>
                  <a href={url} target="_blank" rel="noopener noreferrer" className="text-gold-300 hover:text-gold-100">{label}</a>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wider text-white">Quick links</h2>
          <ul className="mt-4 space-y-2 text-sm">
            {QUICK_LINKS.map((l) => (
              <li key={l.href}><Link href={l.href} className="hover:text-gold-300">{l.label}</Link></li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wider text-white">Examinations</h2>
          <ul className="mt-4 space-y-2 text-sm">
            {categories.map((c) => (
              <li key={c.id}><Link href={`/exams/${c.slug}`} className="hover:text-gold-300">{c.name}</Link></li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wider text-white">Contact</h2>
          <ul className="mt-4 space-y-3 text-sm">
            {contact.phone && (
              <li className="flex gap-2"><Phone className="h-4 w-4 shrink-0 text-gold-300" /><a href={`tel:${contact.phone.replace(/\s/g, "")}`}>{contact.phone}</a></li>
            )}
            {contact.email && (
              <li className="flex gap-2"><Mail className="h-4 w-4 shrink-0 text-gold-300" /><a href={`mailto:${contact.email}`}>{contact.email}</a></li>
            )}
            {contact.address && (
              <li className="flex gap-2"><MapPin className="h-4 w-4 shrink-0 text-gold-300" /><span>{contact.address}</span></li>
            )}
            <li><Link href="/contact" className="font-semibold text-gold-300 hover:text-gold-100">Send an enquiry →</Link></li>
          </ul>
        </div>
      </Container>
      <div className="border-t border-white/10">
        <Container className="flex flex-col gap-3 py-6 text-xs text-navy-300 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} Aimers by Armaan Sood. All rights reserved.</p>
          <ul className="flex flex-wrap gap-4">
            {LEGAL_LINKS.map((l) => (
              <li key={l.href}><Link href={l.href} className="hover:text-gold-300">{l.label}</Link></li>
            ))}
          </ul>
        </Container>
      </div>
    </footer>
  );
}
```

- [ ] **Step 6: Create `app/(public)/layout.tsx`**

```tsx
import { Header } from "@/components/brand/header";
import { Footer } from "@/components/brand/footer";
import { WhatsAppButton } from "@/components/brand/whatsapp-button";
import { listExamCategories } from "@/lib/content/catalog";
import { getSiteContent } from "@/lib/content/site-content";
import { normalizeIndianNumber } from "@/lib/whatsapp";

export const revalidate = 3600;

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const [categories, contact, social, whatsapp] = await Promise.all([
    listExamCategories(),
    getSiteContent("contact"),
    getSiteContent("social"),
    getSiteContent("whatsapp"),
  ]);

  return (
    <>
      <Header />
      <main id="main">{children}</main>
      <Footer categories={categories} contact={contact} social={social} />
      {normalizeIndianNumber(whatsapp.number) && <WhatsAppButton number={whatsapp.number} messages={whatsapp.messages} />}
    </>
  );
}
```

- [ ] **Step 7: Create the placeholder auth pages and the 404 page**

`app/(public)/login/page.tsx`:

```tsx
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: "Student Login", path: "/login", noIndex: true });

export default function LoginPage() {
  return (
    <Container className="flex min-h-[60vh] max-w-lg flex-col items-center justify-center py-16 text-center">
      <h1 className="text-3xl font-extrabold">Student Login</h1>
      <p className="mt-4 text-slate-600">
        Student accounts are opening very soon. In the meantime, our team is happy to help you with admissions on WhatsApp or through the contact form.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <ButtonLink href="/contact">Contact us</ButtonLink>
        <ButtonLink href="/courses" variant="outline">Explore courses</ButtonLink>
      </div>
    </Container>
  );
}
```

`app/(public)/register/page.tsx`:

```tsx
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: "Register", path: "/register", noIndex: true });

export default function RegisterPage() {
  return (
    <Container className="flex min-h-[60vh] max-w-lg flex-col items-center justify-center py-16 text-center">
      <h1 className="text-3xl font-extrabold">Register with Aimers</h1>
      <p className="mt-4 text-slate-600">
        Online registration opens very soon. Send us an admission enquiry and our team will help you get started.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <ButtonLink href="/contact">Send an admission enquiry</ButtonLink>
        <ButtonLink href="/courses" variant="outline">Explore courses</ButtonLink>
      </div>
    </Container>
  );
}
```

`app/not-found.tsx`:

```tsx
import { ButtonLink } from "@/components/ui/button";
import { Logo } from "@/components/brand/logo";

export default function NotFound() {
  return (
    <main id="main" className="flex min-h-screen flex-col items-center justify-center gap-6 px-4 text-center">
      <Logo />
      <h1 className="text-3xl font-extrabold">Page not found</h1>
      <p className="max-w-md text-slate-600">The page you are looking for doesn&apos;t exist or has moved.</p>
      <div className="flex gap-3">
        <ButtonLink href="/">Go home</ButtonLink>
        <ButtonLink href="/courses" variant="outline">Explore courses</ButtonLink>
      </div>
    </main>
  );
}
```

- [ ] **Step 8: Run the e2e tests and check that they pass**

Run: `npm run test:e2e`
Expected: PASS for the smoke tests (`/login`, `/register`, 404) and the layout tests, on both the desktop and mobile projects.

- [ ] **Step 9: Lint, typecheck and commit**

```bash
npm run lint && npm run typecheck
git add -A
git commit -m "feat: add public layout with header, footer, WhatsApp menu and e2e harness"
```

---

### Task 8: Enquiry backend and form

**Files:**
- Create: `lib/rate-limit.ts`, `lib/enquiries/schema.ts`, `lib/enquiries/create-enquiry.ts`, `lib/enquiries/actions.ts`, `components/features/public/enquiry-form.tsx`, `tests/integration/enquiry.test.ts`, `tests/unit/enquiry-schema.test.ts`

**Interfaces:**
- Consumes: the `RateLimit` and `Enquiry` models, `connectDB`, and `ENQUIRY_PURPOSES`.
- Produces:
  - `checkRateLimit(key: string, limit: number, windowSec: number): Promise<boolean>`
  - `enquirySchema` (Zod) and `type EnquiryInput`
  - `createEnquiry(raw: unknown, ctx: { ip: string }): Promise<CreateEnquiryResult>`
  - `submitEnquiry(prev: EnquiryFormState, formData: FormData): Promise<EnquiryFormState>` (server action) and `type EnquiryFormState`
  - `<EnquiryForm source: string defaultPurpose?: EnquiryPurpose />`

- [ ] **Step 1: Write the failing schema test**

`tests/unit/enquiry-schema.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { enquirySchema } from "@/lib/enquiries/schema";

const valid = { name: "Simran Kaur", mobile: "98765 43210", email: "", purpose: "admission", message: "Hi", source: "contact" };

describe("enquirySchema", () => {
  it("accepts a valid enquiry and normalises mobile and empty email", () => {
    const r = enquirySchema.parse(valid);
    expect(r.mobile).toBe("9876543210");
    expect(r.email).toBeUndefined();
  });
  it("accepts +91 prefixed numbers", () => {
    expect(enquirySchema.parse({ ...valid, mobile: "+91-98765-43210" }).mobile).toBe("9876543210");
  });
  it("rejects bad mobile, short name, bad email and unknown purpose", () => {
    const r = enquirySchema.safeParse({ ...valid, mobile: "12345", name: "A", email: "nope", purpose: "spam" });
    expect(r.success).toBe(false);
    const fields = Object.keys(r.error!.flatten().fieldErrors).sort();
    expect(fields).toEqual(["email", "mobile", "name", "purpose"]);
  });
});
```

- [ ] **Step 2: Write the failing integration test**

`tests/integration/enquiry.test.ts`:

```ts
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Enquiry } from "@/lib/db/models";
import { checkRateLimit } from "@/lib/rate-limit";
import { createEnquiry } from "@/lib/enquiries/create-enquiry";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const input = { name: "Simran Kaur", mobile: "9876543210", purpose: "course", message: "Fees?", source: "home" };

describe("checkRateLimit", () => {
  it("allows up to the limit within a window, then blocks", async () => {
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await checkRateLimit("k", 3, 3600));
    expect(results).toEqual([true, true, true, false]);
    expect(await checkRateLimit("other", 3, 3600)).toBe(true);
  });
});

describe("createEnquiry", () => {
  it("saves a valid enquiry", async () => {
    expect(await createEnquiry(input, { ip: "1.1.1.1" })).toEqual({ ok: true });
    const saved = await Enquiry.findOne().lean();
    expect(saved).toMatchObject({ name: "Simran Kaur", mobile: "9876543210", purpose: "course", source: "home", status: "new" });
  });

  it("returns field errors and saves nothing for invalid input", async () => {
    const r = await createEnquiry({ ...input, mobile: "1" }, { ip: "1.1.1.1" });
    expect(r).toMatchObject({ ok: false, reason: "invalid" });
    if (!r.ok && r.reason === "invalid") expect(r.fieldErrors.mobile).toBeTruthy();
    expect(await Enquiry.countDocuments()).toBe(0);
  });

  it("silently drops honeypot submissions", async () => {
    expect(await createEnquiry({ ...input, website: "http://spam" }, { ip: "1.1.1.1" })).toEqual({ ok: true });
    expect(await Enquiry.countDocuments()).toBe(0);
  });

  it("rate-limits to 5 enquiries per IP per hour", async () => {
    for (let i = 0; i < 5; i++) expect((await createEnquiry(input, { ip: "2.2.2.2" })).ok).toBe(true);
    expect(await createEnquiry(input, { ip: "2.2.2.2" })).toEqual({ ok: false, reason: "rate_limited" });
    expect(await Enquiry.countDocuments()).toBe(5);
  });
});
```

- [ ] **Step 3: Run the tests and check that they fail**

Run: `npm test -- tests/unit/enquiry-schema.test.ts tests/integration/enquiry.test.ts`
Expected: FAIL, because the modules are not found.

- [ ] **Step 4: Implement `lib/rate-limit.ts`**

```ts
import { connectDB } from "@/lib/db/connect";
import { RateLimit } from "@/lib/db/models";

/** Fixed-window counter stored in MongoDB (TTL-cleaned). Returns true while within the limit. */
export async function checkRateLimit(key: string, limit: number, windowSec: number): Promise<boolean> {
  await connectDB();
  const windowMs = windowSec * 1000;
  const bucket = Math.floor(Date.now() / windowMs);
  const doc = await RateLimit.findOneAndUpdate(
    { key: `${key}:${bucket}` },
    { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((bucket + 1) * windowMs) } },
    { upsert: true, new: true },
  ).lean();
  return (doc?.count ?? 1) <= limit;
}
```

- [ ] **Step 5: Implement `lib/enquiries/schema.ts`**

```ts
import { z } from "zod";
import { ENQUIRY_PURPOSES } from "./purposes";

export const enquirySchema = z.object({
  name: z.string().trim().min(2, "Please enter your full name").max(100),
  mobile: z
    .string()
    .trim()
    .transform((s) => s.replace(/[\s-]/g, "").replace(/^(\+?91)(?=\d{10}$)/, ""))
    .pipe(z.string().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number")),
  email: z
    .union([z.literal(""), z.email("Enter a valid email address")])
    .optional()
    .transform((v) => (v ? v : undefined)),
  purpose: z.enum(ENQUIRY_PURPOSES, { error: "Please choose a purpose" }),
  message: z.string().trim().max(1000, "Message is too long").default(""),
  source: z.string().trim().max(50).default("contact"),
});

export type EnquiryInput = z.infer<typeof enquirySchema>;
```

- [ ] **Step 6: Implement `lib/enquiries/create-enquiry.ts`**

```ts
import { connectDB } from "@/lib/db/connect";
import { Enquiry } from "@/lib/db/models";
import { checkRateLimit } from "@/lib/rate-limit";
import { enquirySchema, type EnquiryInput } from "./schema";

export type CreateEnquiryResult =
  | { ok: true }
  | { ok: false; reason: "invalid"; fieldErrors: Partial<Record<keyof EnquiryInput, string>> }
  | { ok: false; reason: "rate_limited" };

export async function createEnquiry(raw: unknown, ctx: { ip: string }): Promise<CreateEnquiryResult> {
  const record = (raw ?? {}) as Record<string, unknown>;
  if (typeof record.website === "string" && record.website.trim() !== "") return { ok: true }; // honeypot

  const parsed = enquirySchema.safeParse(record);
  if (!parsed.success) {
    const flat = parsed.error.flatten().fieldErrors as Record<string, string[] | undefined>;
    const fieldErrors: Partial<Record<keyof EnquiryInput, string>> = {};
    for (const [k, msgs] of Object.entries(flat)) if (msgs?.[0]) fieldErrors[k as keyof EnquiryInput] = msgs[0];
    return { ok: false, reason: "invalid", fieldErrors };
  }

  await connectDB();
  if (!(await checkRateLimit(`enquiry:${ctx.ip}`, 5, 3600))) return { ok: false, reason: "rate_limited" };

  await Enquiry.create({ ...parsed.data, email: parsed.data.email ?? null });
  return { ok: true };
}
```

- [ ] **Step 7: Run the tests and check that they pass**

Run: `npm test -- tests/unit/enquiry-schema.test.ts tests/integration/enquiry.test.ts`
Expected: PASS (8 tests). If Zod 4 reports `flatten()` as deprecated, switch both call sites to `z.flattenError(error).fieldErrors`. The behaviour is the same.

- [ ] **Step 8: Implement the server action `lib/enquiries/actions.ts`**

```ts
"use server";

import { headers } from "next/headers";
import { createEnquiry } from "./create-enquiry";

export type EnquiryFormState = {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Record<string, string>;
};

export async function submitEnquiry(_prev: EnquiryFormState, formData: FormData): Promise<EnquiryFormState> {
  const h = await headers();
  const ip = h.get("x-nf-client-connection-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const result = await createEnquiry(Object.fromEntries(formData), { ip });

  if (result.ok) return { status: "success", message: "Thank you! Our team will contact you shortly." };
  if (result.reason === "rate_limited") {
    return { status: "error", message: "Too many enquiries from your network. Please try again later or message us on WhatsApp." };
  }
  return { status: "error", message: "Please correct the highlighted fields.", fieldErrors: result.fieldErrors };
}
```

- [ ] **Step 9: Implement `components/features/public/enquiry-form.tsx`**

```tsx
"use client";

import { useActionState } from "react";
import { CheckCircle2 } from "lucide-react";
import { submitEnquiry, type EnquiryFormState } from "@/lib/enquiries/actions";
import { ENQUIRY_PURPOSES, ENQUIRY_PURPOSE_LABELS, type EnquiryPurpose } from "@/lib/enquiries/purposes";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const initial: EnquiryFormState = { status: "idle" };
const inputCls =
  "mt-1 block w-full rounded-lg border border-navy-200 bg-white px-3 py-2.5 text-sm text-navy-900 shadow-sm focus:border-navy-500 focus:outline-none focus:ring-2 focus:ring-gold-300";

function Field({ label, name, error, children }: { label: string; name: string; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={name} className="block text-sm font-medium text-navy-900">{label}</label>
      {children}
      {error && <p id={`${name}-error`} className="mt-1 text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
}

export function EnquiryForm({ source, defaultPurpose = "admission" }: { source: string; defaultPurpose?: EnquiryPurpose }) {
  const [state, action, pending] = useActionState(submitEnquiry, initial);
  const fe = state.fieldErrors ?? {};

  if (state.status === "success") {
    return (
      <div role="status" className="flex flex-col items-center gap-3 rounded-2xl bg-emerald-50 p-8 text-center">
        <CheckCircle2 className="h-10 w-10 text-emerald-600" />
        <p className="font-display text-lg font-semibold text-navy-900">{state.message}</p>
      </div>
    );
  }

  return (
    <form action={action} noValidate className="space-y-4">
      <input type="hidden" name="source" value={source} />
      <div className="hidden" aria-hidden>
        <label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" name="name" error={fe.name}>
          <input id="name" name="name" required autoComplete="name" className={cn(inputCls, fe.name && "border-red-400")} aria-invalid={!!fe.name} aria-describedby={fe.name ? "name-error" : undefined} />
        </Field>
        <Field label="Mobile number" name="mobile" error={fe.mobile}>
          <input id="mobile" name="mobile" type="tel" inputMode="numeric" required autoComplete="tel" className={cn(inputCls, fe.mobile && "border-red-400")} aria-invalid={!!fe.mobile} aria-describedby={fe.mobile ? "mobile-error" : undefined} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Email (optional)" name="email" error={fe.email}>
          <input id="email" name="email" type="email" autoComplete="email" className={cn(inputCls, fe.email && "border-red-400")} aria-invalid={!!fe.email} aria-describedby={fe.email ? "email-error" : undefined} />
        </Field>
        <Field label="Purpose" name="purpose" error={fe.purpose}>
          <select id="purpose" name="purpose" defaultValue={defaultPurpose} className={inputCls}>
            {ENQUIRY_PURPOSES.map((p) => <option key={p} value={p}>{ENQUIRY_PURPOSE_LABELS[p]}</option>)}
          </select>
        </Field>
      </div>
      <Field label="Message (optional)" name="message" error={fe.message}>
        <textarea id="message" name="message" rows={4} className={inputCls} />
      </Field>
      {state.status === "error" && state.message && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{state.message}</p>
      )}
      <Button type="submit" size="lg" disabled={pending} className="w-full sm:w-auto">
        {pending ? "Sending…" : "Send enquiry"}
      </Button>
    </form>
  );
}
```

- [ ] **Step 10: Typecheck, lint and commit**

```bash
npm run typecheck && npm run lint && npm test
git add -A
git commit -m "feat: add rate-limited enquiry backend, server action and enquiry form"
```

(The form gets its end-to-end test in Task 13, once the contact page exists.)

---

### Task 9: Homepage

**Files:**
- Create:
  - `components/features/public/{course-card,category-card,faculty-card,testimonial-card,free-resource-card,why-choose-grid}.tsx`
  - `components/features/home/{hero,exam-categories,featured-courses,why-choose,about-preview,faculty-preview,results-preview,free-resources-preview,enquiry-section}.tsx`
  - `app/(public)/page.tsx`
- Modify: `tests/e2e/routes.ts`
- Test: `tests/e2e/home.spec.ts`

**Interfaces:**
- Consumes: all content layer functions, `formatINR`, `discountPercent`, `formatValidity`, the UI primitives, `EnquiryForm`, `buildMetadata`, `organizationJsonLd`, `JsonLd`.
- Produces:
  - `<CourseCard course: CourseSummary />`
  - `<CategoryCard category: ExamCategorySummary />`
  - `<FacultyCard faculty: FacultySummary />`
  - `<TestimonialCard t: TestimonialItem />`
  - `<FreeResourceCard r: FreeResourceItem />`
  - `<WhyChooseGrid items />`
  - These are reused by Tasks 10–12.

- [ ] **Step 1: Add the homepage to the smoke routes and write a homepage test**

Append to `SMOKE_ROUTES` in `tests/e2e/routes.ts`:

```ts
  { path: "/", heading: /aim higher/i },
```

`tests/e2e/home.spec.ts`:

```ts
import { expect, test } from "@playwright/test";

test("homepage shows the main sections and links to courses", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Explore Courses" }).first()).toBeVisible();
  for (const heading of ["Courses & examinations", "Featured courses", "Why choose Aimers?", "About Aimers", "Admission enquiry"]) {
    await expect(page.getByRole("heading", { level: 2, name: heading })).toBeVisible();
  }
  await expect(page.getByRole("link", { name: /PAU CET Complete Course 2027/ })).toBeVisible();
  // No testimonials are seeded, so the results section must not render
  await expect(page.getByRole("heading", { name: "Results & student stories" })).toHaveCount(0);
});
```

- [ ] **Step 2: Run the tests and check that they fail**

Run: `npx playwright test tests/e2e/smoke.spec.ts tests/e2e/home.spec.ts --project=desktop`
Expected: FAIL, because `/` returns 404.

- [ ] **Step 3: Create the shared cards**

`components/features/public/course-card.tsx`:

```tsx
import Link from "next/link";
import { ArrowRight, Clock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { discountPercent, formatINR, formatValidity } from "@/lib/format";
import type { CourseSummary } from "@/lib/content/types";

export function CourseCard({ course }: { course: CourseSummary }) {
  const discount = discountPercent(course.price, course.mrp);
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg">
      <div className="relative flex h-36 items-end bg-gradient-to-br from-navy-900 to-navy-700 p-4">
        <div aria-hidden className="absolute right-4 top-4 h-16 w-16 rounded-full border-4 border-gold-500/30" />
        <Badge tone="gold">{course.category.shortName}</Badge>
      </div>
      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-lg font-bold leading-snug">
          <Link href={`/courses/${course.slug}`} className="after:absolute after:inset-0 focus:outline-none">
            <span className="relative">{course.title}</span>
          </Link>
        </h3>
        <p className="mt-2 line-clamp-2 text-sm text-slate-600">{course.description}</p>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
          <span>{formatValidity(course.validityDays)}</span>
          {course.durationText && (
            <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{course.durationText}</span>
          )}
        </div>
        <div className="mt-auto flex items-end justify-between pt-5">
          <div>
            {course.isFree ? (
              <span className="text-xl font-extrabold text-emerald-700">Free</span>
            ) : (
              <div className="flex items-baseline gap-2">
                <span className="text-xl font-extrabold text-navy-900">{formatINR(course.price)}</span>
                {discount !== null && course.mrp !== null && (
                  <>
                    <span className="text-sm text-slate-400 line-through">{formatINR(course.mrp)}</span>
                    <span className="text-xs font-bold text-emerald-700">{discount}% off</span>
                  </>
                )}
              </div>
            )}
          </div>
          <span className="inline-flex items-center gap-1 text-sm font-semibold text-gold-700 group-hover:gap-2 transition-all">
            View <ArrowRight className="h-4 w-4" />
          </span>
        </div>
      </div>
    </article>
  );
}
```

`components/features/public/category-card.tsx`:

```tsx
import Link from "next/link";
import { ArrowRight, GraduationCap } from "lucide-react";
import type { ExamCategorySummary } from "@/lib/content/types";

export function CategoryCard({ category }: { category: ExamCategorySummary }) {
  return (
    <Link
      href={`/exams/${category.slug}`}
      className="group flex flex-col rounded-2xl border border-navy-100 bg-white p-6 shadow-sm transition hover:border-gold-300 hover:shadow-lg"
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-navy-900 text-gold-300">
        <GraduationCap className="h-6 w-6" />
      </span>
      <h3 className="mt-4 text-lg font-bold">{category.name}</h3>
      <p className="mt-2 flex-1 text-sm text-slate-600">{category.description}</p>
      <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-gold-700 transition-all group-hover:gap-2">
        Explore courses <ArrowRight className="h-4 w-4" />
      </span>
    </Link>
  );
}
```

`components/features/public/faculty-card.tsx`:

```tsx
import Link from "next/link";
import { Avatar } from "@/components/ui/avatar";
import type { FacultySummary } from "@/lib/content/types";

export function FacultyCard({ faculty }: { faculty: FacultySummary }) {
  return (
    <Link
      href={`/faculty/${faculty.slug}`}
      className="flex flex-col items-center rounded-2xl border border-navy-100 bg-white p-6 text-center shadow-sm transition hover:border-gold-300 hover:shadow-lg"
    >
      <Avatar name={faculty.name} photo={faculty.photo} size={96} className="ring-4 ring-gold-100" />
      <h3 className="mt-4 text-lg font-bold">{faculty.name}</h3>
      {faculty.title && <p className="text-sm font-medium text-gold-700">{faculty.title}</p>}
      {faculty.qualifications && <p className="mt-1 text-sm text-slate-600">{faculty.qualifications}</p>}
      {faculty.subjectsAtAimers.length > 0 && (
        <p className="mt-2 text-xs text-slate-500">Teaches: {faculty.subjectsAtAimers.join(", ")}</p>
      )}
    </Link>
  );
}
```

`components/features/public/testimonial-card.tsx`:

```tsx
import { Quote } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import type { TestimonialItem } from "@/lib/content/types";

export function TestimonialCard({ t }: { t: TestimonialItem }) {
  return (
    <figure className="flex h-full flex-col rounded-2xl border border-navy-100 bg-white p-6 shadow-sm">
      <Quote className="h-6 w-6 text-gold-500" aria-hidden />
      <blockquote className="mt-3 flex-1 text-sm leading-relaxed text-slate-700">“{t.quote}”</blockquote>
      <figcaption className="mt-5 flex items-center gap-3">
        <Avatar name={t.studentName} photo={t.photo} size={44} />
        <div>
          <p className="font-semibold text-navy-900">{t.studentName}</p>
          <p className="text-xs text-slate-500">
            {t.exam} {t.year}{t.achievement ? ` · ${t.achievement}` : ""}
          </p>
        </div>
      </figcaption>
    </figure>
  );
}
```

`components/features/public/free-resource-card.tsx`:

```tsx
import { ClipboardCheck, FileText, Newspaper, Play } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { FreeResourceItem, FreeResourceType } from "@/lib/content/types";

export const FREE_RESOURCE_LABELS: Record<FreeResourceType, string> = {
  demo_lecture: "Demo lecture",
  sample_test: "Sample test",
  notes: "Free notes",
  article: "Article",
};

const ICONS = { demo_lecture: Play, sample_test: ClipboardCheck, notes: FileText, article: Newspaper } as const;

export function FreeResourceCard({ r }: { r: FreeResourceItem }) {
  const Icon = ICONS[r.type];
  return (
    <a
      href={r.url}
      target="_blank"
      rel="noopener noreferrer"
      className="flex gap-4 rounded-2xl border border-navy-100 bg-white p-5 shadow-sm transition hover:border-gold-300 hover:shadow-md"
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gold-50 text-gold-700">
        <Icon className="h-5 w-5" />
      </span>
      <div>
        <Badge tone="green">Free · {FREE_RESOURCE_LABELS[r.type]}</Badge>
        <h3 className="mt-2 font-semibold text-navy-900">{r.title}</h3>
        {r.description && <p className="mt-1 text-sm text-slate-600">{r.description}</p>}
      </div>
    </a>
  );
}
```

`components/features/public/why-choose-grid.tsx`:

```tsx
import { BookOpen, ClipboardCheck, GraduationCap, Headphones, IndianRupee, ListChecks, TrendingUp, Video } from "lucide-react";
import type { SiteContentMap, WhyIcon } from "@/lib/content/site-content";

const ICONS: Record<WhyIcon, typeof Video> = {
  faculty: GraduationCap,
  live: Video,
  tests: ClipboardCheck,
  practice: ListChecks,
  analysis: TrendingUp,
  material: BookOpen,
  affordable: IndianRupee,
  support: Headphones,
};

export function WhyChooseGrid({ items }: { items: SiteContentMap["whyChoose"]["items"] }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((item) => {
        const Icon = ICONS[item.icon] ?? GraduationCap;
        return (
          <div key={item.title} className="rounded-2xl border border-navy-100 bg-white p-6">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gold-50 text-gold-700">
              <Icon className="h-5 w-5" />
            </span>
            <h3 className="mt-4 font-bold">{item.title}</h3>
            <p className="mt-1.5 text-sm text-slate-600">{item.description}</p>
          </div>
        );
      })}
    </div>
  );
}
```

- [ ] **Step 4: Create the homepage sections**

`components/features/home/hero.tsx`:

```tsx
import { Check } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import type { SiteContentMap } from "@/lib/content/site-content";
import type { ExamCategorySummary } from "@/lib/content/types";
import Link from "next/link";

export function Hero({ hero, categories }: { hero: SiteContentMap["hero"]; categories: ExamCategorySummary[] }) {
  return (
    <section className="relative overflow-hidden bg-gradient-to-br from-navy-950 via-navy-900 to-navy-700 text-white">
      <div aria-hidden className="absolute -right-32 -top-32 h-96 w-96 rounded-full bg-gold-500/10 blur-3xl" />
      <Container className="relative grid items-center gap-12 py-16 sm:py-24 lg:grid-cols-[1.2fr_1fr]">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-gold-300">{hero.eyebrow}</p>
          <h1 className="mt-4 text-4xl font-extrabold leading-tight text-white sm:text-5xl">{hero.headline}</h1>
          <p className="mt-5 max-w-xl text-base text-navy-100 sm:text-lg">{hero.description}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink href={hero.primaryCta.href} size="lg">{hero.primaryCta.label}</ButtonLink>
            <ButtonLink href={hero.secondaryCta.href} size="lg" variant="outline-light">{hero.secondaryCta.label}</ButtonLink>
          </div>
          <ul className="mt-8 grid gap-2 sm:grid-cols-2">
            {hero.highlights.map((h) => (
              <li key={h} className="flex items-center gap-2 text-sm text-navy-100">
                <Check className="h-4 w-4 text-gold-300" /> {h}
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-3xl border border-white/10 bg-white/5 p-6 backdrop-blur">
          <p className="text-sm font-semibold uppercase tracking-wider text-gold-300">Prepare for</p>
          <ul className="mt-4 space-y-3">
            {categories.map((c) => (
              <li key={c.id}>
                <Link href={`/exams/${c.slug}`} className="flex items-center justify-between rounded-xl bg-white/5 px-4 py-3 font-semibold text-white transition hover:bg-white/10">
                  {c.name}
                  <span aria-hidden className="text-gold-300">→</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </Container>
    </section>
  );
}
```

`components/features/home/exam-categories.tsx`:

```tsx
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { CategoryCard } from "@/components/features/public/category-card";
import type { ExamCategorySummary } from "@/lib/content/types";

export function ExamCategories({ categories }: { categories: ExamCategorySummary[] }) {
  return (
    <section className="py-16 sm:py-20">
      <Container>
        <SectionHeading eyebrow="What we teach" title="Courses & examinations" description="Choose your examination to see the courses, batches and resources available." />
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {categories.map((c) => <CategoryCard key={c.id} category={c} />)}
        </div>
      </Container>
    </section>
  );
}
```

`components/features/home/featured-courses.tsx`:

```tsx
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { CourseCard } from "@/components/features/public/course-card";
import type { CourseSummary } from "@/lib/content/types";

export function FeaturedCourses({ courses }: { courses: CourseSummary[] }) {
  if (courses.length === 0) return null;
  return (
    <section className="bg-navy-50/60 py-16 sm:py-20">
      <Container>
        <SectionHeading eyebrow="Enrol now" title="Featured courses" description="Structured courses with live classes, study material and online tests." />
        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((c) => <CourseCard key={c.id} course={c} />)}
        </div>
        <div className="mt-10 text-center">
          <ButtonLink href="/courses" variant="secondary">View all courses</ButtonLink>
        </div>
      </Container>
    </section>
  );
}
```

`components/features/home/why-choose.tsx`:

```tsx
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { WhyChooseGrid } from "@/components/features/public/why-choose-grid";
import type { SiteContentMap } from "@/lib/content/site-content";

export function WhyChoose({ content }: { content: SiteContentMap["whyChoose"] }) {
  return (
    <section className="py-16 sm:py-20">
      <Container>
        <SectionHeading eyebrow="The Aimers advantage" title={content.title} description={content.description} />
        <div className="mt-10"><WhyChooseGrid items={content.items} /></div>
      </Container>
    </section>
  );
}
```

`components/features/home/about-preview.tsx`:

```tsx
import { Eye, Target } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import type { SiteContentMap } from "@/lib/content/site-content";

type Props = { about: SiteContentMap["about"]; visionMission: SiteContentMap["visionMission"] };

export function AboutPreview({ about, visionMission }: Props) {
  return (
    <section className="bg-navy-950 py-16 text-white sm:py-20">
      <Container className="grid gap-10 lg:grid-cols-2">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-gold-300">Who we are</p>
          <h2 className="mt-2 text-2xl font-bold text-white sm:text-3xl">About Aimers</h2>
          <p className="mt-4 text-navy-100">{about.intro}</p>
          <ButtonLink href="/about" variant="outline-light" className="mt-6">Read our story</ButtonLink>
        </div>
        <div className="grid gap-5">
          <div className="rounded-2xl bg-white/5 p-6 ring-1 ring-white/10">
            <h3 className="flex items-center gap-2 text-lg font-bold text-gold-300"><Eye className="h-5 w-5" /> Our vision</h3>
            <p className="mt-2 text-sm text-navy-100">{visionMission.vision}</p>
          </div>
          <div className="rounded-2xl bg-white/5 p-6 ring-1 ring-white/10">
            <h3 className="flex items-center gap-2 text-lg font-bold text-gold-300"><Target className="h-5 w-5" /> Our mission</h3>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-navy-100">
              {visionMission.mission.map((m) => <li key={m}>{m}</li>)}
            </ul>
          </div>
        </div>
      </Container>
    </section>
  );
}
```

`components/features/home/faculty-preview.tsx`:

```tsx
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { FacultyCard } from "@/components/features/public/faculty-card";
import type { FacultySummary } from "@/lib/content/types";

export function FacultyPreview({ faculty }: { faculty: FacultySummary[] }) {
  if (faculty.length === 0) return null;
  return (
    <section className="py-16 sm:py-20">
      <Container>
        <SectionHeading eyebrow="Learn from the best" title="Meet our faculty" />
        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {faculty.map((f) => <FacultyCard key={f.id} faculty={f} />)}
        </div>
        <div className="mt-10 text-center"><ButtonLink href="/faculty" variant="outline">View all faculty</ButtonLink></div>
      </Container>
    </section>
  );
}
```

`components/features/home/results-preview.tsx`:

```tsx
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { TestimonialCard } from "@/components/features/public/testimonial-card";
import type { TestimonialItem } from "@/lib/content/types";

export function ResultsPreview({ testimonials }: { testimonials: TestimonialItem[] }) {
  if (testimonials.length === 0) return null;
  return (
    <section className="bg-gold-50/60 py-16 sm:py-20">
      <Container>
        <SectionHeading eyebrow="Success stories" title="Results & student stories" />
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {testimonials.map((t) => <TestimonialCard key={t.id} t={t} />)}
        </div>
        <div className="mt-10 text-center"><ButtonLink href="/results" variant="outline">See all results</ButtonLink></div>
      </Container>
    </section>
  );
}
```

`components/features/home/free-resources-preview.tsx`:

```tsx
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { FreeResourceCard } from "@/components/features/public/free-resource-card";
import type { FreeResourceItem } from "@/lib/content/types";

export function FreeResourcesPreview({ resources }: { resources: FreeResourceItem[] }) {
  if (resources.length === 0) return null;
  return (
    <section className="py-16 sm:py-20">
      <Container>
        <SectionHeading eyebrow="Try before you enrol" title="Free resources" description="Demo lectures, sample tests and notes, free for everyone." />
        <div className="mt-10 grid gap-5 md:grid-cols-2">
          {resources.map((r) => <FreeResourceCard key={r.id} r={r} />)}
        </div>
        <div className="mt-10 text-center"><ButtonLink href="/free-resources" variant="outline">All free resources</ButtonLink></div>
      </Container>
    </section>
  );
}
```

`components/features/home/enquiry-section.tsx`:

```tsx
import { Clock, Mail, Phone } from "lucide-react";
import { Container } from "@/components/ui/container";
import { EnquiryForm } from "@/components/features/public/enquiry-form";
import type { SiteContentMap } from "@/lib/content/site-content";

export function EnquirySection({ contact }: { contact: SiteContentMap["contact"] }) {
  return (
    <section id="enquiry" className="bg-navy-50/60 py-16 sm:py-20">
      <Container className="grid gap-10 lg:grid-cols-[1fr_1.4fr]">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-gold-600">Talk to us</p>
          <h2 className="mt-2 text-2xl font-bold sm:text-3xl">Admission enquiry</h2>
          <p className="mt-3 text-slate-600">Share your details and our team will call you back to help you choose the right course.</p>
          <ul className="mt-6 space-y-3 text-sm">
            {contact.phone && <li className="flex items-center gap-2"><Phone className="h-4 w-4 text-gold-600" />{contact.phone}</li>}
            {contact.email && <li className="flex items-center gap-2"><Mail className="h-4 w-4 text-gold-600" />{contact.email}</li>}
            {contact.hours && <li className="flex items-center gap-2"><Clock className="h-4 w-4 text-gold-600" />{contact.hours}</li>}
          </ul>
        </div>
        <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-navy-100 sm:p-8">
          <EnquiryForm source="home" />
        </div>
      </Container>
    </section>
  );
}
```

- [ ] **Step 5: Create `app/(public)/page.tsx`**

```tsx
import { Hero } from "@/components/features/home/hero";
import { ExamCategories } from "@/components/features/home/exam-categories";
import { FeaturedCourses } from "@/components/features/home/featured-courses";
import { WhyChoose } from "@/components/features/home/why-choose";
import { AboutPreview } from "@/components/features/home/about-preview";
import { FacultyPreview } from "@/components/features/home/faculty-preview";
import { ResultsPreview } from "@/components/features/home/results-preview";
import { FreeResourcesPreview } from "@/components/features/home/free-resources-preview";
import { EnquirySection } from "@/components/features/home/enquiry-section";
import { JsonLd } from "@/components/seo/json-ld";
import { listCourses, listExamCategories } from "@/lib/content/catalog";
import { listFaculty, listTestimonials } from "@/lib/content/people";
import { listFreeResources } from "@/lib/content/resources";
import { getSiteContent } from "@/lib/content/site-content";
import { buildMetadata, organizationJsonLd } from "@/lib/seo";

export const revalidate = 3600;
export const metadata = buildMetadata({ path: "/" });

export default async function HomePage() {
  const [hero, about, visionMission, whyChoose, contact, categories, courses, faculty, testimonials, resources] = await Promise.all([
    getSiteContent("hero"),
    getSiteContent("about"),
    getSiteContent("visionMission"),
    getSiteContent("whyChoose"),
    getSiteContent("contact"),
    listExamCategories(),
    listCourses(),
    listFaculty(),
    listTestimonials({ limit: 3 }),
    listFreeResources(),
  ]);

  return (
    <>
      <JsonLd data={organizationJsonLd()} />
      <Hero hero={hero} categories={categories} />
      <ExamCategories categories={categories} />
      <FeaturedCourses courses={courses.slice(0, 6)} />
      <WhyChoose content={whyChoose} />
      <AboutPreview about={about} visionMission={visionMission} />
      <FacultyPreview faculty={faculty.slice(0, 4)} />
      <ResultsPreview testimonials={testimonials} />
      <FreeResourcesPreview resources={resources.slice(0, 4)} />
      <EnquirySection contact={contact} />
    </>
  );
}
```

- [ ] **Step 6: Run the tests and check that they pass**

Run: `npx playwright test tests/e2e/smoke.spec.ts tests/e2e/home.spec.ts`
Expected: PASS on desktop and mobile.

- [ ] **Step 7: Check the page visually on a phone-sized and a desktop-sized screen**

Run `npm run dev` (with a seeded `.env.local` database). Open `http://localhost:3000` at 375 px and 1280 px wide (browser dev tools). Check that:
- nothing overflows horizontally
- gold is only used on navy, or for buttons and accents
- the WhatsApp button doesn't cover the enquiry form's submit button

- [ ] **Step 8: Lint, typecheck and commit**

```bash
npm run lint && npm run typecheck
git add -A
git commit -m "feat: add homepage with hero, categories, courses, why-choose, about, faculty and enquiry sections"
```

---

### Task 10: Courses list, exam category pages and course detail page

**Files:**
- Create: `app/(public)/courses/page.tsx`, `app/(public)/courses/[slug]/page.tsx`, `app/(public)/exams/[slug]/page.tsx`, `tests/e2e/courses.spec.ts`
- Modify: `tests/e2e/routes.ts`

**Interfaces:**
- Consumes: `listCourses`, `listExamCategories`, `getExamCategory`, `getCourse`, `getSiteContent`, `CourseCard`, `FacultyCard`, `buildMetadata`, `courseJsonLd`, `JsonLd`, `formatINR`, `discountPercent`, `formatValidity`, `formatDate`, `buildWhatsAppLink`, `normalizeIndianNumber`.

- [ ] **Step 1: Add the routes and write the failing tests**

Append to `SMOKE_ROUTES`:

```ts
  { path: "/courses", heading: /all courses/i },
  { path: "/exams/pau-cet", heading: /pau cet/i },
  { path: "/courses/pau-cet-complete-course-2027", heading: /pau cet complete course 2027/i },
```

`tests/e2e/courses.spec.ts`:

```ts
import { expect, test } from "@playwright/test";

test("course detail shows price, validity, open batch, syllabus and a Buy Now that goes to login", async ({ page }) => {
  await page.goto("/courses/pau-cet-complete-course-2027");
  await expect(page.getByText("₹9,999").first()).toBeVisible();
  await expect(page.getByText("₹14,999").first()).toBeVisible();
  await expect(page.getByText("1 year access").first()).toBeVisible();
  await expect(page.getByText("PAU CET 2027 — Batch A")).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Syllabus" })).toBeVisible();
  const buy = page.getByRole("link", { name: "Buy Now" });
  await expect(buy).toHaveAttribute("href", "/login?next=/courses/pau-cet-complete-course-2027");
});

test("exam category page lists only its courses", async ({ page }) => {
  await page.goto("/exams/ppmet");
  await expect(page.getByRole("link", { name: /PPMET Complete Course 2027/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /PAU CET Complete Course 2027/ })).toHaveCount(0);
});

test("unknown course and category return 404", async ({ page }) => {
  expect((await page.goto("/courses/does-not-exist"))?.status()).toBe(404);
  expect((await page.goto("/exams/does-not-exist"))?.status()).toBe(404);
});
```

- [ ] **Step 2: Run the tests and check that they fail**

Run: `npx playwright test tests/e2e/courses.spec.ts tests/e2e/smoke.spec.ts --project=desktop`
Expected: FAIL, because the pages return 404.

- [ ] **Step 3: Create `app/(public)/courses/page.tsx`**

```tsx
import { PageHero } from "@/components/ui/page-hero";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { ButtonLink } from "@/components/ui/button";
import { CourseCard } from "@/components/features/public/course-card";
import { listCourses, listExamCategories } from "@/lib/content/catalog";
import { buildMetadata } from "@/lib/seo";
import Link from "next/link";

export const revalidate = 3600;
export const metadata = buildMetadata({
  title: "All Courses",
  description: "Online courses for PAU CET, PPMET, university entrance and agriculture competitive examinations.",
  path: "/courses",
});

export default async function CoursesPage() {
  const [categories, courses] = await Promise.all([listExamCategories(), listCourses()]);
  return (
    <>
      <PageHero eyebrow="Courses" title="All courses" description="Pick your examination and find the course and batch that suits you." />
      <Container className="py-14">
        <nav aria-label="Examinations" className="flex flex-wrap gap-2">
          {categories.map((c) => (
            <Link key={c.id} href={`#${c.slug}`} className="rounded-full border border-navy-200 px-4 py-1.5 text-sm font-medium text-navy-900 hover:border-gold-500 hover:bg-gold-50">
              {c.shortName}
            </Link>
          ))}
        </nav>
        {courses.length === 0 && (
          <div className="mt-10"><EmptyState title="Courses are being added" description="New courses will be published here shortly." action={<ButtonLink href="/contact">Ask us about courses</ButtonLink>} /></div>
        )}
        {categories.map((cat) => {
          const items = courses.filter((c) => c.category.slug === cat.slug);
          if (items.length === 0) return null;
          return (
            <section key={cat.id} id={cat.slug} className="mt-12 scroll-mt-24">
              <div className="flex items-end justify-between gap-4">
                <h2 className="text-2xl font-bold">{cat.name}</h2>
                <Link href={`/exams/${cat.slug}`} className="text-sm font-semibold text-gold-700 hover:underline">About this exam →</Link>
              </div>
              <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((c) => <CourseCard key={c.id} course={c} />)}
              </div>
            </section>
          );
        })}
      </Container>
    </>
  );
}
```

- [ ] **Step 4: Create `app/(public)/exams/[slug]/page.tsx`**

```tsx
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHero } from "@/components/ui/page-hero";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { ButtonLink } from "@/components/ui/button";
import { CourseCard } from "@/components/features/public/course-card";
import { getExamCategory, listCourses } from "@/lib/content/catalog";
import { buildMetadata } from "@/lib/seo";

export const revalidate = 3600;
export async function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const cat = await getExamCategory(slug);
  if (!cat) return buildMetadata({ title: "Examination not found", path: `/exams/${slug}`, noIndex: true });
  return buildMetadata({ title: `${cat.name} Coaching`, description: cat.description, path: `/exams/${cat.slug}` });
}

export default async function ExamCategoryPage({ params }: Props) {
  const { slug } = await params;
  const cat = await getExamCategory(slug);
  if (!cat) notFound();
  const courses = await listCourses({ categorySlug: cat.slug });

  return (
    <>
      <PageHero eyebrow="Examination" title={cat.name} description={cat.description} />
      <Container className="py-14">
        <h2 className="text-2xl font-bold">Courses for {cat.shortName}</h2>
        {courses.length === 0 ? (
          <div className="mt-6">
            <EmptyState
              title="New batches are coming soon"
              description={`Send us an enquiry and we will tell you as soon as ${cat.shortName} batches open.`}
              action={<ButtonLink href="/contact">Send an enquiry</ButtonLink>}
            />
          </div>
        ) : (
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {courses.map((c) => <CourseCard key={c.id} course={c} />)}
          </div>
        )}
        <div className="mt-14 rounded-2xl bg-navy-900 p-8 text-white sm:flex sm:items-center sm:justify-between">
          <div>
            <h2 className="text-xl font-bold text-white">Not sure which course is right for you?</h2>
            <p className="mt-1 text-navy-100">Our team will help you choose based on your target year and preparation level.</p>
          </div>
          <ButtonLink href="/contact" className="mt-4 sm:mt-0">Talk to us</ButtonLink>
        </div>
      </Container>
    </>
  );
}
```

- [ ] **Step 5: Create `app/(public)/courses/[slug]/page.tsx`**

```tsx
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, Check, Clock, MessageCircle, ShieldCheck } from "lucide-react";
import { Container } from "@/components/ui/container";
import { Badge } from "@/components/ui/badge";
import { ButtonLink, buttonClasses } from "@/components/ui/button";
import { FacultyCard } from "@/components/features/public/faculty-card";
import { JsonLd } from "@/components/seo/json-ld";
import { getCourse } from "@/lib/content/catalog";
import { getSiteContent } from "@/lib/content/site-content";
import { discountPercent, formatDate, formatINR, formatValidity } from "@/lib/format";
import { buildMetadata, courseJsonLd } from "@/lib/seo";
import { buildWhatsAppLink, normalizeIndianNumber } from "@/lib/whatsapp";

export const revalidate = 3600;
export async function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const course = await getCourse(slug);
  if (!course) return buildMetadata({ title: "Course not found", path: `/courses/${slug}`, noIndex: true });
  return buildMetadata({ title: course.title, description: course.description, path: `/courses/${course.slug}` });
}

export default async function CourseDetailPage({ params }: Props) {
  const { slug } = await params;
  const course = await getCourse(slug);
  if (!course) notFound();
  const whatsapp = await getSiteContent("whatsapp");
  const discount = discountPercent(course.price, course.mrp);
  const buyHref = `/login?next=/courses/${course.slug}`;

  return (
    <>
      <JsonLd data={courseJsonLd(course)} />
      <section className="bg-gradient-to-br from-navy-950 via-navy-900 to-navy-700 py-12 text-white sm:py-16">
        <Container>
          <nav aria-label="Breadcrumb" className="text-sm text-navy-200">
            <Link href="/courses" className="hover:text-gold-300">Courses</Link> /{" "}
            <Link href={`/exams/${course.category.slug}`} className="hover:text-gold-300">{course.category.shortName}</Link>
          </nav>
          <Badge tone="gold" className="mt-4">{course.category.name}</Badge>
          <h1 className="mt-3 max-w-3xl text-3xl font-extrabold text-white sm:text-4xl">{course.title}</h1>
          <p className="mt-4 max-w-2xl text-navy-100">{course.description}</p>
          <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm text-navy-100">
            <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-gold-300" />{formatValidity(course.validityDays)}</span>
            {course.durationText && <span className="inline-flex items-center gap-1.5"><Clock className="h-4 w-4 text-gold-300" />{course.durationText}</span>}
          </div>
        </Container>
      </section>

      <Container className="grid gap-10 py-12 lg:grid-cols-[1fr_360px]">
        <div className="space-y-12">
          {course.highlights.length > 0 && (
            <section>
              <h2 className="text-2xl font-bold">What you get</h2>
              <ul className="mt-5 grid gap-3 sm:grid-cols-2">
                {course.highlights.map((h) => (
                  <li key={h} className="flex gap-2 text-sm"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />{h}</li>
                ))}
              </ul>
            </section>
          )}

          {course.subjects.length > 0 && (
            <section>
              <h2 className="text-2xl font-bold">Subjects covered</h2>
              <div className="mt-4 flex flex-wrap gap-2">
                {course.subjects.map((s) => <Badge key={s}>{s}</Badge>)}
              </div>
            </section>
          )}

          {course.syllabus.length > 0 && (
            <section>
              <h2 className="text-2xl font-bold">Syllabus</h2>
              <div className="mt-5 divide-y divide-navy-100 rounded-2xl border border-navy-100">
                {course.syllabus.map((s) => (
                  <details key={s.title} className="group p-5">
                    <summary className="flex cursor-pointer list-none items-center justify-between font-semibold text-navy-900">
                      {s.title}
                      <span aria-hidden className="text-gold-600 transition group-open:rotate-45">+</span>
                    </summary>
                    <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-slate-600">
                      {s.items.map((i) => <li key={i}>{i}</li>)}
                    </ul>
                  </details>
                ))}
              </div>
            </section>
          )}

          <section>
            <h2 className="text-2xl font-bold">Batches</h2>
            {course.openBatches.length === 0 ? (
              <p className="mt-3 text-sm text-slate-600">No batches are open right now. Send us an enquiry to be told when the next batch opens.</p>
            ) : (
              <ul className="mt-5 grid gap-3 sm:grid-cols-2">
                {course.openBatches.map((b) => (
                  <li key={b.id} className="rounded-xl border border-navy-100 p-4">
                    <p className="font-semibold text-navy-900">{b.name}</p>
                    <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-slate-600">
                      <CalendarDays className="h-4 w-4 text-gold-600" /> Starts {formatDate(b.startDate)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {course.faculty.length > 0 && (
            <section>
              <h2 className="text-2xl font-bold">Your faculty</h2>
              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                {course.faculty.map((f) => <FacultyCard key={f.id} faculty={f} />)}
              </div>
            </section>
          )}
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl border border-navy-100 bg-white p-6 shadow-lg">
            {course.isFree ? (
              <p className="text-3xl font-extrabold text-emerald-700">Free</p>
            ) : (
              <div>
                <div className="flex items-baseline gap-3">
                  <span className="text-3xl font-extrabold text-navy-900">{formatINR(course.price)}</span>
                  {discount !== null && course.mrp !== null && <span className="text-lg text-slate-400 line-through">{formatINR(course.mrp)}</span>}
                </div>
                {discount !== null && <p className="mt-1 text-sm font-bold text-emerald-700">You save {discount}%</p>}
              </div>
            )}
            <p className="mt-3 text-sm text-slate-600">{formatValidity(course.validityDays)} from the date of activation.</p>
            <ButtonLink href={buyHref} size="lg" className="mt-6 w-full">Buy Now</ButtonLink>
            {normalizeIndianNumber(whatsapp.number) && (
              <a
                href={buildWhatsAppLink(whatsapp.number, `${whatsapp.messages.course} (${course.title})`)}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonClasses({ variant: "outline", size: "lg", className: "mt-3 w-full" })}
              >
                <MessageCircle className="h-5 w-5" /> Ask on WhatsApp
              </a>
            )}
            <p className="mt-4 text-xs text-slate-500">Secure online payment via Razorpay. Bank transfer also accepted — contact us.</p>
          </div>
        </aside>
      </Container>
    </>
  );
}
```

- [ ] **Step 6: Run the tests and check that they pass**

Run: `npx playwright test tests/e2e/courses.spec.ts tests/e2e/smoke.spec.ts`
Expected: PASS.

- [ ] **Step 7: Lint, typecheck and commit**

```bash
npm run lint && npm run typecheck
git add -A
git commit -m "feat: add courses list, exam category and course detail pages"
```

---

### Task 11: Faculty pages

**Files:**
- Create: `app/(public)/faculty/page.tsx`, `app/(public)/faculty/[slug]/page.tsx`
- Modify: `tests/e2e/routes.ts`

**Interfaces:**
- Consumes: `listFaculty`, `getFaculty`, `FacultyCard`, `Avatar`, `PageHero`, `EmptyState`, `buildMetadata`.

- [ ] **Step 1: Add the routes and check that they fail**

Append to `SMOKE_ROUTES`:

```ts
  { path: "/faculty", heading: /our faculty/i },
  { path: "/faculty/armaan-sood", heading: /armaan sood/i },
```

Run: `npx playwright test tests/e2e/smoke.spec.ts --project=desktop -g faculty`
Expected: FAIL (404).

- [ ] **Step 2: Create `app/(public)/faculty/page.tsx`**

```tsx
import { PageHero } from "@/components/ui/page-hero";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { FacultyCard } from "@/components/features/public/faculty-card";
import { listFaculty } from "@/lib/content/people";
import { buildMetadata } from "@/lib/seo";

export const revalidate = 3600;
export const metadata = buildMetadata({ title: "Our Faculty", description: "Meet the teachers behind Aimers.", path: "/faculty" });

export default async function FacultyPage() {
  const faculty = await listFaculty();
  return (
    <>
      <PageHero eyebrow="Faculty" title="Our faculty" description="Qualified, experienced teachers who know your examination inside out." />
      <Container className="py-14">
        {faculty.length === 0 ? (
          <EmptyState title="Faculty profiles are being added" />
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {faculty.map((f) => <FacultyCard key={f.id} faculty={f} />)}
          </div>
        )}
      </Container>
    </>
  );
}
```

- [ ] **Step 3: Create `app/(public)/faculty/[slug]/page.tsx`**

```tsx
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Container } from "@/components/ui/container";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { getFaculty } from "@/lib/content/people";
import { buildMetadata } from "@/lib/seo";

export const revalidate = 3600;
export async function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const f = await getFaculty(slug);
  if (!f) return buildMetadata({ title: "Faculty not found", path: `/faculty/${slug}`, noIndex: true });
  return buildMetadata({ title: f.name, description: f.bio || `${f.name} — faculty at Aimers.`, path: `/faculty/${f.slug}` });
}

export default async function FacultyProfilePage({ params }: Props) {
  const { slug } = await params;
  const f = await getFaculty(slug);
  if (!f) notFound();

  const facts = [
    ["Qualifications", f.qualifications],
    ["University", f.university],
    ["Specialisation", f.specialisation],
    ["Teaching experience", f.experience],
    ["Academic background", f.background],
  ].filter(([, v]) => v);

  return (
    <>
      <section className="bg-gradient-to-br from-navy-950 via-navy-900 to-navy-700 py-14 text-white">
        <Container className="flex flex-col items-center gap-6 text-center sm:flex-row sm:text-left">
          <Avatar name={f.name} photo={f.photo} size={128} className="ring-4 ring-gold-500/40" />
          <div>
            <h1 className="text-3xl font-extrabold text-white sm:text-4xl">{f.name}</h1>
            {f.title && <p className="mt-1 font-medium text-gold-300">{f.title}</p>}
            {f.subjectsAtAimers.length > 0 && (
              <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
                {f.subjectsAtAimers.map((s) => <Badge key={s} tone="gold">{s}</Badge>)}
              </div>
            )}
          </div>
        </Container>
      </section>
      <Container className="grid gap-10 py-12 lg:grid-cols-[1.5fr_1fr]">
        <div>
          <h2 className="text-2xl font-bold">About</h2>
          <p className="mt-4 whitespace-pre-line leading-relaxed text-slate-700">{f.bio}</p>
        </div>
        {facts.length > 0 && (
          <dl className="space-y-4 rounded-2xl border border-navy-100 p-6">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</dt>
                <dd className="mt-1 text-navy-900">{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </Container>
    </>
  );
}
```

- [ ] **Step 4: Run the tests and check that they pass, then commit**

Run: `npx playwright test tests/e2e/smoke.spec.ts -g faculty`
Expected: PASS.

```bash
npm run lint && npm run typecheck
git add -A
git commit -m "feat: add faculty list and profile pages"
```

---

### Task 12: About, results, free resources, test series and study material pages

**Files:**
- Create: `app/(public)/about/page.tsx`, `app/(public)/results/page.tsx`, `app/(public)/free-resources/page.tsx`, `app/(public)/test-series/page.tsx`, `app/(public)/study-material/page.tsx`
- Modify: `tests/e2e/routes.ts`

**Interfaces:**
- Consumes: `getSiteContent`, `listTestimonials`, `listFreeResources`, `WhyChooseGrid`, `TestimonialCard`, `FreeResourceCard`, `FREE_RESOURCE_LABELS`, `PageHero`, `EmptyState`, `ButtonLink`, `buildMetadata`.

- [ ] **Step 1: Add the routes and check that they fail**

Append to `SMOKE_ROUTES`:

```ts
  { path: "/about", heading: /about aimers/i },
  { path: "/results", heading: /results/i },
  { path: "/free-resources", heading: /free resources/i },
  { path: "/test-series", heading: /test series/i },
  { path: "/study-material", heading: /study material/i },
```

Run: `npx playwright test tests/e2e/smoke.spec.ts --project=desktop`
Expected: FAIL for the five new routes.

- [ ] **Step 2: Create `app/(public)/about/page.tsx`**

```tsx
import { Eye, Target } from "lucide-react";
import { PageHero } from "@/components/ui/page-hero";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { ButtonLink } from "@/components/ui/button";
import { WhyChooseGrid } from "@/components/features/public/why-choose-grid";
import { getSiteContent } from "@/lib/content/site-content";
import { buildMetadata } from "@/lib/seo";

export const revalidate = 3600;
export const metadata = buildMetadata({ title: "About Us", description: "The story, vision and teaching approach of Aimers by Armaan Sood.", path: "/about" });

export default async function AboutPage() {
  const [about, vm, why] = await Promise.all([getSiteContent("about"), getSiteContent("visionMission"), getSiteContent("whyChoose")]);
  return (
    <>
      <PageHero eyebrow="About us" title={about.title} description={about.intro} />
      <Container className="py-14">
        <div className="grid gap-6 md:grid-cols-3">
          {about.sections.map((s) => (
            <section key={s.title} className="rounded-2xl border border-navy-100 p-6">
              <h2 className="text-lg font-bold">{s.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{s.body}</p>
            </section>
          ))}
        </div>
        <div className="mt-14 grid gap-6 md:grid-cols-2">
          <section className="rounded-2xl bg-navy-900 p-8 text-white">
            <h2 className="flex items-center gap-2 text-xl font-bold text-gold-300"><Eye className="h-5 w-5" /> Our vision</h2>
            <p className="mt-3 text-navy-100">{vm.vision}</p>
          </section>
          <section className="rounded-2xl bg-navy-900 p-8 text-white">
            <h2 className="flex items-center gap-2 text-xl font-bold text-gold-300"><Target className="h-5 w-5" /> Our mission</h2>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-navy-100">
              {vm.mission.map((m) => <li key={m}>{m}</li>)}
            </ul>
          </section>
        </div>
        <div className="mt-16">
          <SectionHeading title={why.title} description={why.description} />
          <div className="mt-10"><WhyChooseGrid items={why.items} /></div>
        </div>
        <div className="mt-14 text-center"><ButtonLink href="/courses" size="lg">Explore our courses</ButtonLink></div>
      </Container>
    </>
  );
}
```

- [ ] **Step 3: Create `app/(public)/results/page.tsx`**

```tsx
import { PageHero } from "@/components/ui/page-hero";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { ButtonLink } from "@/components/ui/button";
import { TestimonialCard } from "@/components/features/public/testimonial-card";
import { listTestimonials } from "@/lib/content/people";
import { buildMetadata } from "@/lib/seo";

export const revalidate = 3600;
export const metadata = buildMetadata({ title: "Results & Testimonials", description: "Results and stories from Aimers students.", path: "/results" });

export default async function ResultsPage() {
  const testimonials = await listTestimonials();
  return (
    <>
      <PageHero eyebrow="Success stories" title="Results & testimonials" description="Hear from students who prepared with Aimers." />
      <Container className="py-14">
        {testimonials.length === 0 ? (
          <EmptyState
            title="Student results will be published here"
            description="We only publish results and reviews with our students' permission. Check back soon."
            action={<ButtonLink href="/courses">Explore courses</ButtonLink>}
          />
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {testimonials.map((t) => <TestimonialCard key={t.id} t={t} />)}
          </div>
        )}
      </Container>
    </>
  );
}
```

- [ ] **Step 4: Create `app/(public)/free-resources/page.tsx`**

```tsx
import { PageHero } from "@/components/ui/page-hero";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { ButtonLink } from "@/components/ui/button";
import { FreeResourceCard } from "@/components/features/public/free-resource-card";
import { listFreeResources } from "@/lib/content/resources";
import type { FreeResourceType } from "@/lib/content/types";
import { buildMetadata } from "@/lib/seo";

export const revalidate = 3600;
export const metadata = buildMetadata({ title: "Free Resources", description: "Free demo lectures, sample tests and notes from Aimers.", path: "/free-resources" });

const SECTIONS: { type: FreeResourceType; heading: string }[] = [
  { type: "demo_lecture", heading: "Demo lectures" },
  { type: "sample_test", heading: "Sample tests" },
  { type: "notes", heading: "Free notes" },
  { type: "article", heading: "Articles" },
];

export default async function FreeResourcesPage() {
  const resources = await listFreeResources();
  return (
    <>
      <PageHero eyebrow="Free for everyone" title="Free resources" description="Try our teaching before you enrol: demo lectures, sample tests and free notes." />
      <Container className="py-14">
        {resources.length === 0 ? (
          <EmptyState title="Free resources are coming soon" description="Demo lectures, sample tests and notes will be added here shortly." action={<ButtonLink href="/courses">Explore courses</ButtonLink>} />
        ) : (
          SECTIONS.map(({ type, heading }) => {
            const items = resources.filter((r) => r.type === type);
            if (items.length === 0) return null;
            return (
              <section key={type} className="mb-12">
                <h2 className="text-2xl font-bold">{heading}</h2>
                <div className="mt-5 grid gap-5 md:grid-cols-2">
                  {items.map((r) => <FreeResourceCard key={r.id} r={r} />)}
                </div>
              </section>
            );
          })
        )}
      </Container>
    </>
  );
}
```

- [ ] **Step 5: Create `app/(public)/test-series/page.tsx`**

```tsx
import { BarChart3, CalendarClock, ClipboardList, FileClock, Layers, Timer } from "lucide-react";
import { PageHero } from "@/components/ui/page-hero";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { ButtonLink } from "@/components/ui/button";
import { FreeResourceCard } from "@/components/features/public/free-resource-card";
import { listFreeResources } from "@/lib/content/resources";
import { buildMetadata } from "@/lib/seo";

export const revalidate = 3600;
export const metadata = buildMetadata({
  title: "Online Test Series",
  description: "Scheduled live tests, chapter-wise practice and full-length mock tests in a real exam interface.",
  path: "/test-series",
});

const TYPES = [
  { icon: CalendarClock, title: "Scheduled live tests", body: "Take the same test as your whole batch at a fixed time, just like the real exam." },
  { icon: ClipboardList, title: "Practice tests", body: "Attempt practice tests any time, at your own pace." },
  { icon: Layers, title: "Chapter, topic & subject tests", body: "Target exactly the areas you are working on." },
  { icon: Timer, title: "Full-length mock tests", body: "Build speed and stamina under real exam timing." },
  { icon: FileClock, title: "Previous-year papers", body: "Practise with real questions from past examinations." },
  { icon: BarChart3, title: "Instant results & analysis", body: "See your score immediately, with subject- and chapter-wise insights." },
];

const STEPS = ["Enrol in a course", "Open Tests on your dashboard", "Attempt in a real exam-style interface", "Get your score and analysis instantly"];

export default async function TestSeriesPage() {
  const samples = await listFreeResources({ type: "sample_test" });
  return (
    <>
      <PageHero eyebrow="Practice that pays off" title="Online test series" description="An exam engine built into Aimers: timer, question palette, mark-for-review and instant results." />
      <Container className="py-14">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {TYPES.map(({ icon: Icon, title, body }) => (
            <div key={title} className="rounded-2xl border border-navy-100 p-6">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy-900 text-gold-300"><Icon className="h-5 w-5" /></span>
              <h2 className="mt-4 text-lg font-bold">{title}</h2>
              <p className="mt-1.5 text-sm text-slate-600">{body}</p>
            </div>
          ))}
        </div>
        <section className="mt-16">
          <SectionHeading title="How it works" />
          <ol className="mx-auto mt-8 grid max-w-4xl gap-4 sm:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s} className="rounded-2xl bg-navy-50 p-5 text-center">
                <span className="mx-auto flex h-9 w-9 items-center justify-center rounded-full bg-gold-500 font-bold text-navy-950">{i + 1}</span>
                <p className="mt-3 text-sm font-medium text-navy-900">{s}</p>
              </li>
            ))}
          </ol>
        </section>
        {samples.length > 0 && (
          <section className="mt-16">
            <h2 className="text-2xl font-bold">Free sample tests</h2>
            <div className="mt-5 grid gap-5 md:grid-cols-2">{samples.map((r) => <FreeResourceCard key={r.id} r={r} />)}</div>
          </section>
        )}
        <div className="mt-14 text-center"><ButtonLink href="/courses" size="lg">Find a course with test series</ButtonLink></div>
      </Container>
    </>
  );
}
```

Note: if `BarChart3` is missing from your lucide-react version, use `ChartColumn`.

- [ ] **Step 6: Create `app/(public)/study-material/page.tsx`**

```tsx
import { BookMarked, FileQuestion, FileText, History, NotebookPen, Star } from "lucide-react";
import { PageHero } from "@/components/ui/page-hero";
import { Container } from "@/components/ui/container";
import { ButtonLink } from "@/components/ui/button";
import { FreeResourceCard } from "@/components/features/public/free-resource-card";
import { listFreeResources } from "@/lib/content/resources";
import { buildMetadata } from "@/lib/seo";

export const revalidate = 3600;
export const metadata = buildMetadata({
  title: "Study Material",
  description: "Chapter-wise notes, practice papers, previous-year papers and revision material.",
  path: "/study-material",
});

const TYPES = [
  { icon: FileText, title: "Chapter & topic-wise notes", body: "Clear, exam-focused notes prepared by our faculty." },
  { icon: NotebookPen, title: "Practice papers", body: "Worksheets to strengthen every chapter." },
  { icon: History, title: "Previous-year papers", body: "Past papers to understand the exam pattern." },
  { icon: Star, title: "Important questions", body: "Hand-picked questions that matter most." },
  { icon: FileQuestion, title: "Question banks", body: "Large question sets for thorough practice." },
  { icon: BookMarked, title: "Revision material", body: "Short notes for quick last-minute revision." },
];

export default async function StudyMaterialPage() {
  const notes = await listFreeResources({ type: "notes" });
  return (
    <>
      <PageHero eyebrow="Learn anywhere" title="Study material" description="Download course material from your dashboard, organised by subject, chapter and topic." />
      <Container className="py-14">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {TYPES.map(({ icon: Icon, title, body }) => (
            <div key={title} className="rounded-2xl border border-navy-100 p-6">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gold-50 text-gold-700"><Icon className="h-5 w-5" /></span>
              <h2 className="mt-4 text-lg font-bold">{title}</h2>
              <p className="mt-1.5 text-sm text-slate-600">{body}</p>
            </div>
          ))}
        </div>
        <p className="mt-8 rounded-xl bg-navy-50 p-4 text-sm text-navy-900">
          Course material is available to enrolled students for the batches they have joined. Free notes below are open to everyone.
        </p>
        {notes.length > 0 && (
          <section className="mt-12">
            <h2 className="text-2xl font-bold">Free notes</h2>
            <div className="mt-5 grid gap-5 md:grid-cols-2">{notes.map((r) => <FreeResourceCard key={r.id} r={r} />)}</div>
          </section>
        )}
        <div className="mt-14 text-center"><ButtonLink href="/courses" size="lg">Explore courses</ButtonLink></div>
      </Container>
    </>
  );
}
```

- [ ] **Step 7: Run the tests and check that they pass, then commit**

Run: `npx playwright test tests/e2e/smoke.spec.ts`
Expected: PASS.

```bash
npm run lint && npm run typecheck
git add -A
git commit -m "feat: add about, results, free resources, test series and study material pages"
```

---

### Task 13: FAQ, contact and legal pages

**Files:**
- Create: `app/(public)/faq/page.tsx`, `app/(public)/contact/page.tsx`, `components/features/public/legal-page.tsx`, `app/(public)/privacy/page.tsx`, `app/(public)/terms/page.tsx`, `app/(public)/refund-policy/page.tsx`, `tests/e2e/enquiry.spec.ts`
- Modify: `tests/e2e/routes.ts`

**Interfaces:**
- Consumes: `listFaqs`, `getSiteContent`, `EnquiryForm`, `faqJsonLd`, `JsonLd`, `buildMetadata`, `buildWhatsAppLink`, `normalizeIndianNumber`, `ENQUIRY_PURPOSES`, `ENQUIRY_PURPOSE_LABELS`.
- Produces: `<LegalPage title updated sections: { heading: string; body: string[] }[] />`

- [ ] **Step 1: Add the routes and the enquiry e2e test, and check that they fail**

Append to `SMOKE_ROUTES`:

```ts
  { path: "/faq", heading: /frequently asked questions/i },
  { path: "/contact", heading: /contact us/i },
  { path: "/privacy", heading: /privacy policy/i },
  { path: "/terms", heading: /terms/i },
  { path: "/refund-policy", heading: /refund/i },
```

`tests/e2e/enquiry.spec.ts`:

```ts
import { expect, test } from "@playwright/test";

test.describe.configure({ mode: "serial" });

test("shows validation errors for an invalid enquiry", async ({ page }) => {
  await page.goto("/contact");
  await page.getByLabel("Full name").fill("A");
  await page.getByLabel("Mobile number").fill("12345");
  await page.getByRole("button", { name: "Send enquiry" }).click();
  await expect(page.getByText("Enter a valid 10-digit Indian mobile number")).toBeVisible();
  await expect(page.getByText("Please enter your full name")).toBeVisible();
});

test("submits a valid enquiry", async ({ page }) => {
  await page.goto("/contact");
  await page.getByLabel("Full name").fill("Simran Kaur");
  await page.getByLabel("Mobile number").fill("98765 43210");
  await page.getByLabel("Purpose").selectOption("course");
  await page.getByLabel("Message (optional)").fill("What are the fees for PAU CET?");
  await page.getByRole("button", { name: "Send enquiry" }).click();
  await expect(page.getByRole("status")).toContainText("Thank you");
});
```

Run: `npx playwright test tests/e2e/enquiry.spec.ts tests/e2e/smoke.spec.ts --project=desktop`
Expected: FAIL (404s).

- [ ] **Step 2: Create `app/(public)/faq/page.tsx`**

```tsx
import { PageHero } from "@/components/ui/page-hero";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { ButtonLink } from "@/components/ui/button";
import { JsonLd } from "@/components/seo/json-ld";
import { listFaqs } from "@/lib/content/resources";
import { buildMetadata, faqJsonLd } from "@/lib/seo";

export const revalidate = 3600;
export const metadata = buildMetadata({ title: "FAQ", description: "Answers to common questions about admissions, courses, payments and classes.", path: "/faq" });

export default async function FaqPage() {
  const faqs = await listFaqs();
  const categories = [...new Set(faqs.map((f) => f.category))];
  return (
    <>
      {faqs.length > 0 && <JsonLd data={faqJsonLd(faqs)} />}
      <PageHero eyebrow="Help" title="Frequently asked questions" description="Can't find your answer? Message us on WhatsApp or send an enquiry." />
      <Container className="max-w-3xl py-14">
        {faqs.length === 0 && <EmptyState title="FAQs are being added" />}
        {categories.map((cat) => (
          <section key={cat} className="mb-10">
            <h2 className="text-xl font-bold">{cat}</h2>
            <div className="mt-4 divide-y divide-navy-100 rounded-2xl border border-navy-100">
              {faqs.filter((f) => f.category === cat).map((f) => (
                <details key={f.id} className="group p-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-navy-900">
                    {f.question}
                    <span aria-hidden className="text-xl text-gold-600 transition group-open:rotate-45">+</span>
                  </summary>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600">{f.answer}</p>
                </details>
              ))}
            </div>
          </section>
        ))}
        <div className="text-center"><ButtonLink href="/contact">Still have a question? Contact us</ButtonLink></div>
      </Container>
    </>
  );
}
```

- [ ] **Step 3: Create `app/(public)/contact/page.tsx`**

```tsx
import { Clock, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { PageHero } from "@/components/ui/page-hero";
import { Container } from "@/components/ui/container";
import { EnquiryForm } from "@/components/features/public/enquiry-form";
import { getSiteContent } from "@/lib/content/site-content";
import { ENQUIRY_PURPOSES, ENQUIRY_PURPOSE_LABELS } from "@/lib/enquiries/purposes";
import { buildMetadata } from "@/lib/seo";
import { buildWhatsAppLink, normalizeIndianNumber } from "@/lib/whatsapp";

export const revalidate = 3600;
export const metadata = buildMetadata({ title: "Contact Us", description: "Admissions, course enquiries and student support.", path: "/contact" });

export default async function ContactPage() {
  const [contact, whatsapp] = await Promise.all([getSiteContent("contact"), getSiteContent("whatsapp")]);
  const hasWhatsApp = normalizeIndianNumber(whatsapp.number) !== "";
  const details = [
    { icon: Phone, label: "Phone", value: contact.phone, href: contact.phone ? `tel:${contact.phone.replace(/\s/g, "")}` : undefined },
    { icon: Mail, label: "Email", value: contact.email, href: contact.email ? `mailto:${contact.email}` : undefined },
    { icon: MapPin, label: "Address", value: contact.address },
    { icon: Clock, label: "Hours", value: contact.hours },
  ].filter((d) => d.value);

  return (
    <>
      <PageHero eyebrow="We're here to help" title="Contact us" description="Questions about admissions, courses or your account? Reach out and we'll get back to you." />
      <Container className="grid gap-10 py-14 lg:grid-cols-[1fr_1.4fr]">
        <div className="space-y-6">
          {details.length > 0 && (
            <ul className="space-y-4">
              {details.map(({ icon: Icon, label, value, href }) => (
                <li key={label} className="flex gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-gold-300"><Icon className="h-5 w-5" /></span>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
                    {href ? <a href={href} className="font-medium text-navy-900 hover:underline">{value}</a> : <p className="font-medium text-navy-900">{value}</p>}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {hasWhatsApp && (
            <div className="rounded-2xl bg-[#075E54]/5 p-5 ring-1 ring-[#075E54]/15">
              <p className="flex items-center gap-2 font-semibold text-navy-900"><MessageCircle className="h-5 w-5 text-[#075E54]" /> Chat on WhatsApp</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {ENQUIRY_PURPOSES.map((p) => (
                  <a key={p} href={buildWhatsAppLink(whatsapp.number, whatsapp.messages[p])} target="_blank" rel="noopener noreferrer"
                    className="rounded-lg bg-white px-3 py-2 text-sm font-medium text-navy-900 ring-1 ring-navy-100 hover:ring-[#25D366]">
                    {ENQUIRY_PURPOSE_LABELS[p]}
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-navy-100 sm:p-8">
          <h2 className="text-xl font-bold">Send an enquiry</h2>
          <div className="mt-6"><EnquiryForm source="contact" /></div>
        </div>
      </Container>
    </>
  );
}
```

- [ ] **Step 4: Create `components/features/public/legal-page.tsx`**

```tsx
import { PageHero } from "@/components/ui/page-hero";
import { Container } from "@/components/ui/container";

type Section = { heading: string; body: string[] };

export function LegalPage({ title, updated, sections }: { title: string; updated: string; sections: Section[] }) {
  return (
    <>
      <PageHero title={title} description={`Last updated: ${updated}`} />
      <Container className="max-w-3xl py-14">
        <p className="mb-8 rounded-lg bg-gold-50 px-4 py-3 text-sm text-gold-700 ring-1 ring-gold-300/60">
          Draft policy — to be reviewed by Aimers&apos; legal adviser before launch.
        </p>
        {sections.map((s) => (
          <section key={s.heading} className="mb-8">
            <h2 className="text-xl font-bold">{s.heading}</h2>
            {s.body.map((p, i) => <p key={i} className="mt-3 leading-relaxed text-slate-700">{p}</p>)}
          </section>
        ))}
      </Container>
    </>
  );
}
```

- [ ] **Step 5: Create the three legal pages**

`app/(public)/privacy/page.tsx`:

```tsx
import { LegalPage } from "@/components/features/public/legal-page";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: "Privacy Policy", path: "/privacy" });

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      updated="16 December 2026"
      sections={[
        { heading: "Who we are", body: ["Aimers by Armaan Sood (\"Aimers\", \"we\") operates this website and online learning platform. This policy explains what personal data we collect, why, and how we protect it, in line with India's Digital Personal Data Protection Act, 2023."] },
        { heading: "What we collect", body: ["Information you give us: name, mobile number, email address, city, state, educational qualification, target examination and year, course preferences and date of birth, and — for students under 18 — a parent or guardian's name and email.", "Information created when you use the platform: enrolments, payments (we never store card or bank details; payments are processed by Razorpay), class attendance links, test attempts and results.", "Enquiries you send us through our forms or WhatsApp."] },
        { heading: "Why we use it", body: ["To create and manage your account, provide the courses you purchase, conduct classes and examinations, show your results and performance, issue receipts, respond to enquiries and send important updates about your courses."] },
        { heading: "Students under 18", body: ["If a student is under 18, we require verifiable consent from a parent or guardian before processing the student's data for a purchase. A guardian may contact us at any time to review or withdraw consent."] },
        { heading: "Sharing", body: ["We share data only with service providers who help us run the platform (for example payment processing, hosting, email and video-meeting providers), and only as needed for that purpose, or where required by law. We do not sell personal data."] },
        { heading: "Retention and security", body: ["We keep personal data for as long as your account is active and as required for legal, tax and accounting purposes. We use access controls, encryption in transit and reputable hosting providers to protect your data."] },
        { heading: "Your rights", body: ["You may request access to, correction of, or deletion of your personal data, and may withdraw consent, by contacting us through the Contact page. We will respond within a reasonable time."] },
        { heading: "Contact", body: ["For any privacy questions or requests, please contact us through the Contact page on this website."] },
      ]}
    />
  );
}
```

`app/(public)/terms/page.tsx`:

```tsx
import { LegalPage } from "@/components/features/public/legal-page";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: "Terms & Conditions", path: "/terms" });

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms & Conditions"
      updated="16 December 2026"
      sections={[
        { heading: "Acceptance", body: ["By creating an account or purchasing a course on Aimers, you agree to these terms. If you are under 18, your parent or guardian must agree to them on your behalf."] },
        { heading: "Accounts", body: ["Each account is personal to one student. You must not share your login, class links, study material or test content with anyone else. We may suspend accounts that are shared or misused."] },
        { heading: "Courses and validity", body: ["Course access is valid for the period shown on the course page — one year from activation unless stated otherwise. Access ends automatically when the validity period expires."] },
        { heading: "Content and intellectual property", body: ["All lectures, notes, tests and other material on Aimers are owned by Aimers or its faculty and are provided for your personal learning only. Copying, recording, redistributing or reselling any content is prohibited."] },
        { heading: "Live classes", body: ["Live classes are conducted on third-party platforms such as Google Meet. Schedules may change; we will inform you of any rescheduling or cancellation through the platform."] },
        { heading: "Payments", body: ["Prices are in Indian Rupees. Online payments are processed securely by Razorpay. Offline payments are activated after verification by our team. Refunds are governed by our Refund & Cancellation Policy."] },
        { heading: "Conduct in examinations", body: ["You must attempt tests yourself without unfair means. Results may be withheld or cancelled if misconduct is detected."] },
        { heading: "Limitation of liability", body: ["We work hard to keep the platform available and accurate, but we do not guarantee any particular examination result. To the extent permitted by law, our liability is limited to the amount you paid for the relevant course."] },
        { heading: "Changes", body: ["We may update these terms from time to time. Continued use of the platform after changes means you accept the updated terms."] },
      ]}
    />
  );
}
```

`app/(public)/refund-policy/page.tsx`:

```tsx
import { LegalPage } from "@/components/features/public/legal-page";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: "Refund & Cancellation Policy", path: "/refund-policy" });

export default function RefundPolicyPage() {
  return (
    <LegalPage
      title="Refund & Cancellation Policy"
      updated="16 December 2026"
      sections={[
        { heading: "Overview", body: ["We want every student to be confident before enrolling, which is why we offer free demo content and are happy to answer questions on WhatsApp before you buy."] },
        { heading: "Refund requests", body: ["Refund eligibility, time limits and any deductions will be stated here once finalised by Aimers. Until then, please contact our team before purchasing if you have any questions about refunds."] },
        { heading: "How to request a refund", body: ["Send a request through the Contact page with your registered email, course name and payment reference. Approved refunds are returned to the original payment method; bank processing times apply."] },
        { heading: "Cancellations by Aimers", body: ["If Aimers cancels a course or batch before it starts, you may choose a full refund or a transfer to another batch or course."] },
        { heading: "After a refund", body: ["Access to the course, its classes, material and tests ends once a refund is processed."] },
      ]}
    />
  );
}
```

- [ ] **Step 6: Run the tests and check that they pass**

Run: `npx playwright test tests/e2e/enquiry.spec.ts tests/e2e/smoke.spec.ts`
Expected: PASS. The enquiry tests run serially, and the rate limit of 5 per IP per hour is not reached.

- [ ] **Step 7: Lint, typecheck and commit**

```bash
npm run lint && npm run typecheck
git add -A
git commit -m "feat: add FAQ, contact with enquiry form, and draft legal pages"
```

---

### Task 14: Sitemap, robots, README and full verification

**Files:**
- Create: `app/sitemap.ts`, `app/robots.ts`, `README.md` (replace the create-next-app README), `tests/e2e/seo.spec.ts`

**Interfaces:**
- Consumes: `listExamCategories`, `listCourses`, `listFaculty`, `absoluteUrl`, `getSiteUrl`.

- [ ] **Step 1: Write the failing SEO e2e test**

`tests/e2e/seo.spec.ts`:

```ts
import { expect, test } from "@playwright/test";

test("sitemap lists static pages, courses, categories and faculty", async ({ request }) => {
  const res = await request.get("/sitemap.xml");
  expect(res.status()).toBe(200);
  const xml = await res.text();
  for (const path of ["/", "/courses", "/courses/pau-cet-complete-course-2027", "/exams/ppmet", "/faculty/armaan-sood", "/contact"]) {
    expect(xml).toContain(`<loc>http://localhost:3100${path === "/" ? "" : path}</loc>`);
  }
});

test("robots.txt allows crawling, blocks private areas and points to the sitemap", async ({ request }) => {
  const txt = await (await request.get("/robots.txt")).text();
  expect(txt).toContain("Disallow: /student");
  expect(txt).toContain("Disallow: /admin");
  expect(txt).toContain("Sitemap: http://localhost:3100/sitemap.xml");
});

test("course page has canonical and Course JSON-LD", async ({ page }) => {
  await page.goto("/courses/pau-cet-complete-course-2027");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "http://localhost:3100/courses/pau-cet-complete-course-2027");
  const ld = await page.locator('script[type="application/ld+json"]').first().textContent();
  expect(JSON.parse(ld!)["@type"]).toBe("Course");
});
```

Run: `npx playwright test tests/e2e/seo.spec.ts --project=desktop`
Expected: FAIL. The sitemap and robots routes return 404. The canonical test may already pass.

- [ ] **Step 2: Create `app/sitemap.ts`**

```ts
import type { MetadataRoute } from "next";
import { listCourses, listExamCategories } from "@/lib/content/catalog";
import { listFaculty } from "@/lib/content/people";
import { getSiteUrl } from "@/lib/seo";

export const revalidate = 3600;

const STATIC_PATHS = [
  "", "/about", "/courses", "/test-series", "/study-material", "/faculty", "/results",
  "/free-resources", "/faq", "/contact", "/privacy", "/terms", "/refund-policy",
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = getSiteUrl();
  const [categories, courses, faculty] = await Promise.all([listExamCategories(), listCourses(), listFaculty()]);
  return [
    ...STATIC_PATHS.map((p) => ({ url: `${base}${p}`, changeFrequency: "weekly" as const, priority: p === "" ? 1 : 0.7 })),
    ...categories.map((c) => ({ url: `${base}/exams/${c.slug}`, changeFrequency: "weekly" as const, priority: 0.8 })),
    ...courses.map((c) => ({ url: `${base}/courses/${c.slug}`, changeFrequency: "weekly" as const, priority: 0.9 })),
    ...faculty.map((f) => ({ url: `${base}/faculty/${f.slug}`, changeFrequency: "monthly" as const, priority: 0.5 })),
  ];
}
```

- [ ] **Step 3: Create `app/robots.ts`**

```ts
import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/student", "/teacher", "/admin", "/api", "/login", "/register"] }],
    sitemap: `${getSiteUrl()}/sitemap.xml`,
  };
}
```

- [ ] **Step 4: Run the test and check that it passes**

Run: `npx playwright test tests/e2e/seo.spec.ts`
Expected: PASS.

- [ ] **Step 5: Replace `README.md`**

````markdown
# Aimers by Armaan Sood

Online coaching platform for PAU CET, PPMET, university entrance and agriculture competitive examinations.
Design: `docs/superpowers/specs/2026-12-16-aimers-platform-design.md`.

## Stack
Next.js 16 · TypeScript · Tailwind CSS 4 · MongoDB Atlas (Mongoose) · Netlify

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
| `npm run build` / `npm start` | Production build / serve (**needs a reachable `MONGODB_URI`**, because pages are pre-rendered from the database) |
| `npm test` | Unit + integration tests (in-memory MongoDB) |
| `npm run test:e2e` | Playwright tests (starts its own seeded in-memory database and dev server on port 3100) |
| `npm run lint` / `npm run typecheck` | Static checks |
| `npm run seed` | Seed the database in `.env.local` |

## Replacing the logo
Replace `public/brand/logo.svg` (for light backgrounds) and `public/brand/logo-light.svg` (for navy backgrounds). Keep a roughly 220×48 aspect ratio, or adjust `width`/`height` in `components/brand/logo.tsx`.

## Deploying to Netlify
1. Create a Netlify site from this repository (build command and publish directory come from `netlify.toml`).
2. Set environment variables: `MONGODB_URI` and `NEXT_PUBLIC_SITE_URL` (e.g. `https://aimers.in`).
3. In MongoDB Atlas → Network Access, allow `0.0.0.0/0` (Netlify has no fixed IPs) and use a strong, database-specific user.
4. Keep an eye on Netlify's monthly credits on the free plan.

## Content
Until the admin panel is built (build step 3), content is edited directly in MongoDB (`sitecontents`, `courses`, `faculties`, `testimonials`, `freeresources`, `faqs`). Pages refresh within an hour (ISR).
Testimonials only appear when both `isPublished` and `consentRecorded` are `true`.
````

- [ ] **Step 6: Run the full verification**

```bash
npm run lint
npm run typecheck
npm test
npm run test:e2e
npm run build   # requires MONGODB_URI in .env.local pointing to a reachable, seeded database
```

Expected:
- lint and typecheck report no errors
- all Vitest suites pass
- all Playwright tests pass on desktop and mobile
- the build completes, with dynamic `[slug]` routes listed as ISR

If you don't yet have an Atlas database, skip `npm run build` and say so in the hand-off. Don't claim it passed.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat: add sitemap, robots and project README"
```

---

## Self-review notes

- **Spec coverage, step 1:**
  - foundation (T1–T3), theme and logo slot (T2), content layer and seed (T4–T5)
  - homepage sections in §6.1 order (T9): nav, hero, categories, featured courses, why choose, about + vision/mission, faculty, results (hidden when empty), free resources (hidden when empty), enquiry + contact, footer with social
  - category landing pages and course pages (T10), faculty (T11), about/results/free resources/test series/study material (T12), FAQ, contact and legal (T13)
  - WhatsApp button with four purposes (T7), SEO metadata, sitemap, robots and JSON-LD (T6, T14)
  - `/login` and `/register` placeholders (T7), ISR on every page, host-neutral code with only `netlify.toml`
  - enquiry rate limit stored in MongoDB with TTL (T8, spec §8)
- **Deliberately deferred to later steps:** shadcn/ui (added in build step 2 for the forms and dialogs in dashboards; the public site uses the small primitives in T2), admin editing and revalidation hooks (build step 3), guardian consent (build step 2).
