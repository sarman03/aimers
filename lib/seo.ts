import type { Metadata } from "next";

export const SITE_NAME = "Aimers by Armaan Sood";
const DEFAULT_TITLE = `${SITE_NAME} — Online Coaching for PAU CET, PPMET & Agriculture Exams`;
const DEFAULT_DESCRIPTION =
  "Live online classes, study material and an integrated online test series for PAU CET, PPMET, university entrance and agriculture competitive examinations.";

/** The link preview picture (WhatsApp, Facebook, X…): the logo on navy, 1200×630. */
export const OG_IMAGE = { url: "/brand/og.png", width: 1200, height: 630, alt: SITE_NAME };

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
    openGraph: { title, description, url, siteName: SITE_NAME, locale: "en_IN", type: "website", images: [OG_IMAGE] },
    twitter: { card: "summary_large_image", title, description, images: [OG_IMAGE.url] },
    robots: opts.noIndex ? { index: false, follow: false } : undefined,
  };
}

export function organizationJsonLd(): object {
  return {
    "@context": "https://schema.org",
    "@type": "EducationalOrganization",
    name: SITE_NAME,
    url: getSiteUrl(),
    logo: absoluteUrl("/brand/logo.png"),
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
