import { Check } from "lucide-react";
import { PageHero } from "@/components/ui/page-hero";
import { Container } from "@/components/ui/container";
import { Reveal, Stagger, StaggerItem } from "@/components/motion/motion";
import { SectionTitle } from "@/components/public-ui/heading";
import { FounderFrame } from "@/components/public-ui/founder-frame";
import { FacultyCard } from "@/components/features/public/faculty-card";
import { WhyChoose } from "@/components/features/home/why-choose";
import { listFaculty } from "@/lib/content/people";
import { getSiteContent } from "@/lib/content/site-content";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: "About Us", description: "The story, vision, teaching approach and faculty of Aimers by Armaan Sood.", path: "/about" });

export default async function AboutPage() {
  const [about, vm, why, faculty] = await Promise.all([
    getSiteContent("about"),
    getSiteContent("visionMission"),
    getSiteContent("whyChoose"),
    listFaculty(),
  ]);
  const founder = faculty[0] ?? null;
  return (
    <>
      <PageHero title={about.title} description={about.intro} crumbs={[{ label: "About us" }]} />

      <section className="py-20 sm:py-28">
        <Container className="grid items-start gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:gap-20">
          <Reveal from="left" className="lg:sticky lg:top-28">
            <FounderFrame person={founder} className="mx-auto aspect-[4/5] w-full max-w-md" sizes="(min-width: 1024px) 26rem, 90vw" />
          </Reveal>
          <div>
            <SectionTitle title="Our story" />
            <Stagger className="mt-8 divide-y divide-navy-100 border-y border-navy-100">
              {about.sections.map((s) => (
                <StaggerItem key={s.title} className="py-7">
                  <h3 className="font-display text-2xl font-bold text-navy-900">{s.title}</h3>
                  <p className="mt-3 text-[17px] leading-relaxed text-slate-600">{s.body}</p>
                </StaggerItem>
              ))}
            </Stagger>
          </div>
        </Container>
      </section>

      <section className="bg-mist py-20 sm:py-28">
        <Container className="grid gap-12 lg:grid-cols-2 lg:gap-20">
          <Reveal from="left">
            <h2 className="font-display text-lg font-semibold text-gold-700">Our vision</h2>
            <blockquote className="mt-4 border-l-2 border-gold-400 pl-6 font-display text-3xl font-semibold leading-snug text-navy-900 sm:text-4xl">
              {vm.vision}
            </blockquote>
          </Reveal>
          <Reveal from="right" delay={0.1}>
            <h2 className="font-display text-lg font-semibold text-gold-700">Our mission</h2>
            <ul className="mt-4 grid gap-4">
              {vm.mission.map((m) => (
                <li key={m} className="flex gap-3 rounded-[20px] bg-white p-5 text-[16px] leading-relaxed text-slate-700 ring-1 ring-inset ring-navy-100">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gold-300/25 text-gold-700"><Check aria-hidden className="h-3.5 w-3.5" /></span>
                  {m}
                </li>
              ))}
            </ul>
          </Reveal>
        </Container>
      </section>

      <WhyChoose content={why} />

      {faculty.length > 0 && (
        <section id="faculty" aria-labelledby="faculty-heading" className="scroll-mt-24 py-20 sm:py-28">
          <Container>
            <SectionTitle id="faculty-heading" title="Our faculty" description="Qualified, experienced teachers who know your examination inside out." />
            <Stagger className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {faculty.map((f) => <StaggerItem key={f.id} className="h-full"><FacultyCard faculty={f} showBio /></StaggerItem>)}
            </Stagger>
          </Container>
        </section>
      )}

    </>
  );
}
