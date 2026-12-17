import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { ExamIcon } from "@/components/features/public/exam-icon";
import { HeroSheet } from "@/components/public-ui/hero-sheet";
import type { SiteContentMap } from "@/lib/content/site-content";
import type { ExamCategorySummary } from "@/lib/content/types";

// Above the fold, so the entrance is CSS (it runs before hydration). The text is centred over an answer-sheet grid.
const enter = "motion-safe:animate-fade-up";

type Props = { hero: SiteContentMap["hero"]; categories: ExamCategorySummary[] };

export function Hero({ hero, categories }: Props) {
  return (
    <section data-surface="dark" className="night grain relative isolate overflow-hidden text-white">
      <HeroSheet />
      <Container className="relative flex flex-col items-center pb-24 pt-16 text-center sm:pb-28 sm:pt-24 lg:pb-32 lg:pt-28">
        <h1 className={`${enter} max-w-[17ch] font-display text-[2.7rem] font-extrabold leading-[1.02] text-white sm:text-6xl lg:text-[4.6rem]`}>
          {hero.headline}
        </h1>
        <p className={`${enter} mt-6 max-w-2xl text-lg leading-relaxed text-navy-100/80`} style={{ animationDelay: "90ms" }}>
          {hero.description}
        </p>
        <div className={`${enter} mt-9 flex w-full flex-col justify-center gap-3 sm:w-auto sm:flex-row`} style={{ animationDelay: "160ms" }}>
          <ButtonLink href={hero.primaryCta.href} variant="cta" size="lg" className="h-13 px-7">
            {hero.primaryCta.label} <ArrowRight aria-hidden className="h-5 w-5" />
          </ButtonLink>
          <ButtonLink href={hero.secondaryCta.href} variant="glass" size="lg" className="h-13 px-7">{hero.secondaryCta.label}</ButtonLink>
        </div>
        {categories.length > 0 && (
          <nav aria-label="Exams" className={`${enter} mt-12`} style={{ animationDelay: "230ms" }}>
            <p className="text-sm text-navy-100/60">Preparing for</p>
            <ul className="mt-3 flex flex-wrap justify-center gap-2">
              {categories.map((c) => (
                <li key={c.id}>
                  <Link
                    href={`/exams/${c.slug}`}
                    className="group inline-flex min-h-11 items-center gap-2 rounded-full bg-night/60 py-1.5 pl-2 pr-4 text-[15px] font-medium text-white ring-1 ring-inset ring-white/10 backdrop-blur-sm transition hover:bg-white/[0.12] hover:ring-gold-300/40"
                  >
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gold-300/15 text-gold-200 transition group-hover:bg-gold-300 group-hover:text-night">
                      <ExamIcon slug={c.slug} className="h-4 w-4" />
                    </span>
                    {c.shortName || c.name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </Container>
    </section>
  );
}
