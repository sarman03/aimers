import { Check } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { CountUp } from "@/components/public-ui/count-up";
import { FounderFrame } from "@/components/public-ui/founder-frame";
import type { SiteContentMap } from "@/lib/content/site-content";
import type { FacultySummary } from "@/lib/content/types";
import { Reveal } from "@/components/motion/motion";

type Props = {
  about: SiteContentMap["about"];
  visionMission: SiteContentMap["visionMission"];
  founder: FacultySummary | null;
  counts: { label: string; value: number }[];
};

export function AboutPreview({ about, visionMission, founder, counts }: Props) {
  const shown = counts.filter((c) => c.value > 0);
  return (
    <section className="py-20 sm:py-28">
      <Container className="grid items-center gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:gap-20">
        <Reveal from="left">
          <FounderFrame person={founder} className="mx-auto aspect-[4/5] w-full max-w-md" sizes="(min-width: 1024px) 26rem, 90vw" />
        </Reveal>
        <Reveal from="right" delay={0.1}>
          <h2 className="font-display text-3xl font-bold leading-[1.08] text-navy-900 sm:text-[2.6rem]">About Aimers</h2>
          <p className="mt-5 text-lg leading-relaxed text-slate-600">{about.intro}</p>
          <blockquote className="mt-8 border-l-2 border-gold-400 pl-5 font-display text-xl font-medium leading-snug text-navy-900 sm:text-2xl">
            {visionMission.vision}
          </blockquote>
          <ul className="mt-8 grid gap-3 sm:grid-cols-2">
            {visionMission.mission.map((m) => (
              <li key={m} className="flex gap-2.5 text-[15px] leading-relaxed text-slate-700">
                <Check aria-hidden className="mt-1 h-4 w-4 shrink-0 text-gold-600" />
                {m}
              </li>
            ))}
          </ul>
          {shown.length > 0 && (
            <dl className="mt-10 grid grid-cols-3 gap-4 border-t border-navy-100 pt-8">
              {shown.map((c) => (
                <div key={c.label} className="flex flex-col">
                  <dt className="text-sm text-slate-500">{c.label}</dt>
                  <dd className="order-first font-display text-4xl font-bold text-navy-900 sm:text-5xl"><CountUp value={c.value} /></dd>
                </div>
              ))}
            </dl>
          )}
          <ButtonLink href="/about" variant="outline" className="mt-10 rounded-xl">Read our story</ButtonLink>
        </Reveal>
      </Container>
    </section>
  );
}
