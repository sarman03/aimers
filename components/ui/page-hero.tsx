import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { HeroSheet } from "@/components/public-ui/hero-sheet";
import { Container } from "./container";

export type Crumb = { label: string; href?: string };

type Props = {
  title: string;
  description?: ReactNode;
  /** The trail after Home. Defaults to the page title. A crumb without `href` is the current page. */
  crumbs?: Crumb[];
  /** Shown beside the text (left on desktop, above on phones), e.g. an avatar or exam icon. */
  media?: ReactNode;
  /** Extra content under the description, e.g. badges or course facts. */
  children?: ReactNode;
};

/**
 * Dark page header for public pages: a breadcrumb, a large display title and a strip of the answer-sheet grid on the
 * right (hidden on phones). The entrance is CSS so it plays before JavaScript loads.
 */
export function PageHero({ title, description, crumbs, media, children }: Props) {
  const trail: Crumb[] = [{ label: "Home", href: "/" }, ...(crumbs ?? [{ label: title }])];
  return (
    <section data-surface="dark" className="night grain relative isolate overflow-hidden text-white">
      <HeroSheet variant="side" />
      <Container className="relative pb-14 pt-10 sm:pb-20 sm:pt-14">
        <nav aria-label="Breadcrumb" className="motion-safe:animate-fade-up">
          <ol className="flex flex-wrap items-center gap-1 text-sm text-navy-100/70">
            {trail.map((c, i) => (
              <li key={`${c.label}-${i}`} className="flex items-center gap-1">
                {i > 0 && <ChevronRight aria-hidden className="h-3.5 w-3.5 text-navy-100/40" />}
                {c.href ? (
                  <Link href={c.href} className="rounded transition hover:text-gold-200">{c.label}</Link>
                ) : (
                  <span aria-current="page" className="text-navy-100/90">{c.label}</span>
                )}
              </li>
            ))}
          </ol>
        </nav>
        <div className="mt-8 flex flex-col gap-6 sm:flex-row sm:items-center sm:gap-8">
          {media && <div className="shrink-0 motion-safe:animate-fade-up" style={{ animationDelay: "60ms" }}>{media}</div>}
          <div className="min-w-0">
            <h1 className="max-w-3xl font-display text-[2.4rem] font-extrabold leading-[1.04] text-white motion-safe:animate-fade-up sm:text-5xl lg:text-[3.6rem]" style={{ animationDelay: "60ms" }}>
              {title}
            </h1>
            {description && (
              <p className="mt-5 max-w-2xl text-lg leading-relaxed text-navy-100/80 motion-safe:animate-fade-up" style={{ animationDelay: "120ms" }}>
                {description}
              </p>
            )}
            {children && <div className="mt-6 motion-safe:animate-fade-up" style={{ animationDelay: "180ms" }}>{children}</div>}
          </div>
        </div>
      </Container>
    </section>
  );
}
