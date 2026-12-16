import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { ExamIcon } from "@/components/features/public/exam-icon";
import type { SiteContentMap } from "@/lib/content/site-content";
import type { ExamCategorySummary } from "@/lib/content/types";

/** Splits the headline so its final word can carry the gold underline stroke. */
function splitHeadline(headline: string): [string, string] {
  const i = headline.trimEnd().lastIndexOf(" ");
  return i === -1 ? ["", headline] : [headline.slice(0, i + 1), headline.slice(i + 1)];
}

// The hero is above the fold, so it animates with CSS (runs before hydration) rather than Motion.
const enter = "motion-safe:animate-fade-up";

export function Hero({ hero, categories }: { hero: SiteContentMap["hero"]; categories: ExamCategorySummary[] }) {
  const [lead, last] = splitHeadline(hero.headline);
  return (
    <section data-surface="dark" className="hero-backdrop relative overflow-hidden text-white">
      <Container className="relative grid items-center gap-12 py-16 sm:py-24 lg:grid-cols-[1.25fr_1fr]">
        <div>
          <p className={`${enter} inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-bold uppercase tracking-[0.18em] text-gold-300 ring-1 ring-white/15`}>
            <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-gold-300" />
            {hero.eyebrow}
          </p>
          <h1 className={`${enter} mt-5 text-4xl font-extrabold leading-[1.1] tracking-tight text-white sm:text-5xl lg:text-[3.5rem]`} style={{ animationDelay: "60ms" }}>
            {lead}
            <span className="relative inline-block whitespace-nowrap text-gold-300">
              {last}
              <svg aria-hidden viewBox="0 0 200 12" preserveAspectRatio="none" className="absolute -bottom-2 left-0 h-3 w-full">
                <path d="M2 9 C 50 3, 120 3, 198 7" pathLength={1} fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeDasharray="1" className="motion-safe:animate-draw" />
              </svg>
            </span>
          </h1>
          <p className={`${enter} mt-6 max-w-xl text-base leading-relaxed text-navy-100 sm:text-lg`} style={{ animationDelay: "120ms" }}>{hero.description}</p>
          <div className={`${enter} mt-8 flex flex-wrap gap-3`} style={{ animationDelay: "180ms" }}>
            <ButtonLink href={hero.primaryCta.href} size="lg" className="w-full sm:w-auto">{hero.primaryCta.label} <ArrowRight className="h-5 w-5" /></ButtonLink>
            <ButtonLink href={hero.secondaryCta.href} size="lg" variant="outline-light" className="w-full sm:w-auto">{hero.secondaryCta.label}</ButtonLink>
          </div>
          <ul className={`${enter} mt-10 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-white/10 pt-6 sm:grid-cols-4`} style={{ animationDelay: "240ms" }}>
            {hero.highlights.map((h) => (
              <li key={h} className="flex items-start gap-2 text-sm leading-snug text-navy-100">
                <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-gold-500/20"><Check className="h-3 w-3 text-gold-300" /></span>
                {h}
              </li>
            ))}
          </ul>
        </div>

        <div className={`${enter} rounded-3xl border border-white/10 bg-white/[0.06] p-5 shadow-2xl shadow-navy-950/40 backdrop-blur sm:p-6`} style={{ animationDelay: "200ms" }}>
          <p className="text-sm font-semibold uppercase tracking-wider text-gold-300">Prepare for</p>
          <ul className="mt-4 space-y-2.5">
            {categories.map((c) => {
              return (
                <li key={c.id}>
                  <Link href={`/exams/${c.slug}`} className="group flex min-h-14 items-center gap-3 rounded-xl bg-white/5 px-3 py-2.5 font-semibold text-white ring-1 ring-white/5 transition duration-200 hover:bg-white/10 hover:ring-gold-300/40">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gold-500/15 text-gold-300 transition group-hover:bg-gold-500 group-hover:text-navy-950">
                      <ExamIcon slug={c.slug} className="h-5 w-5" />
                    </span>
                    <span className="flex-1 leading-snug">{c.name}</span>
                    <ArrowRight aria-hidden className="h-4 w-4 text-gold-300 transition-transform group-hover:translate-x-1" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </Container>
    </section>
  );
}
