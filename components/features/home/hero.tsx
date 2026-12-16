import Link from "next/link";
import { Check } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import type { SiteContentMap } from "@/lib/content/site-content";
import type { ExamCategorySummary } from "@/lib/content/types";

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
