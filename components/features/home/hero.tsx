import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { ExamIcon } from "@/components/features/public/exam-icon";
import { AnswerSheet } from "@/components/public-ui/answer-sheet";
import { FounderFrame } from "@/components/public-ui/founder-frame";
import type { SiteContentMap } from "@/lib/content/site-content";
import type { ExamCategorySummary, FacultySummary } from "@/lib/content/types";

// Above the fold, so the entrance is CSS (it runs before hydration): text first, then the portrait, then the sheet.
const enter = "motion-safe:animate-fade-up";

type Props = { hero: SiteContentMap["hero"]; categories: ExamCategorySummary[]; founder: FacultySummary | null };

export function Hero({ hero, categories, founder }: Props) {
  return (
    <section data-surface="dark" className="night grain relative overflow-hidden text-white">
      <Container className="relative grid items-center gap-14 pb-24 pt-10 sm:pb-28 sm:pt-16 lg:grid-cols-[1.1fr_1fr] lg:gap-10 lg:pb-28 lg:pt-20">
        <div>
          <h1 className={`${enter} max-w-[15ch] font-display text-[2.7rem] font-extrabold leading-[1.02] text-white sm:text-6xl lg:text-[4.4rem]`}>
            {hero.headline}
          </h1>
          <p className={`${enter} mt-6 max-w-xl text-lg leading-relaxed text-navy-100/80`} style={{ animationDelay: "90ms" }}>
            {hero.description}
          </p>
          <div className={`${enter} mt-9 flex flex-col gap-3 sm:flex-row`} style={{ animationDelay: "160ms" }}>
            <ButtonLink href={hero.primaryCta.href} variant="cta" size="lg" className="h-13 px-7">
              {hero.primaryCta.label} <ArrowRight aria-hidden className="h-5 w-5" />
            </ButtonLink>
            <ButtonLink href={hero.secondaryCta.href} variant="glass" size="lg" className="h-13 px-7">{hero.secondaryCta.label}</ButtonLink>
          </div>
          {categories.length > 0 && (
            <nav aria-label="Exams" className={`${enter} mt-10`} style={{ animationDelay: "230ms" }}>
              <p className="text-sm text-navy-100/60">Preparing for</p>
              <ul className="mt-3 flex flex-wrap gap-2">
                {categories.map((c) => (
                  <li key={c.id}>
                    <Link
                      href={`/exams/${c.slug}`}
                      className="group inline-flex min-h-11 items-center gap-2 rounded-full bg-white/[0.06] py-1.5 pl-2 pr-4 text-[15px] font-medium text-white ring-1 ring-inset ring-white/10 transition hover:bg-white/[0.12] hover:ring-gold-300/40"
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
        </div>

        <div className="relative mx-auto w-full max-w-[21rem] sm:max-w-[26rem] lg:mr-0">
          <div className={`${enter}`} style={{ animationDelay: "120ms" }}>
            <FounderFrame person={founder} captionClassName="max-lg:top-0 max-lg:bottom-auto max-lg:bg-gradient-to-b max-lg:pt-5 max-lg:pb-16 lg:text-right" className="aspect-[4/5] w-full shadow-[0_40px_80px_-30px_rgb(0_0_0/0.7)]" />
          </div>
          <p
            className={`${enter} absolute right-3 top-4 hidden lg:inline-flex items-center gap-2 rounded-full bg-night/80 px-3.5 py-2 text-[13px] font-medium text-white ring-1 ring-inset ring-white/15 backdrop-blur sm:-right-4`}
            style={{ animationDelay: "350ms" }}
          >
            <span aria-hidden className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 motion-safe:animate-ping" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
            </span>
            Live classes on Google Meet
          </p>
          <div className={`${enter} absolute -bottom-16 left-1/2 w-[16rem] -translate-x-1/2 rotate-2 sm:w-[17rem] lg:-left-14 lg:translate-x-0 lg:-bottom-12 lg:w-[17.5rem] lg:-rotate-2`} style={{ animationDelay: "420ms" }}>
            <AnswerSheet />
          </div>
        </div>
      </Container>
    </section>
  );
}
