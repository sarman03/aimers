import { Eye, Target } from "lucide-react";
import { PageHero } from "@/components/ui/page-hero";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { ButtonLink } from "@/components/ui/button";
import { FacultyCard } from "@/components/features/public/faculty-card";
import { listFaculty } from "@/lib/content/people";
import { WhyChooseGrid } from "@/components/features/public/why-choose-grid";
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
        {faculty.length > 0 && (
          <section id="faculty" aria-labelledby="faculty-heading" className="mt-16 scroll-mt-24">
            <SectionHeading eyebrow="Learn from the best" title="Our faculty" description="Qualified, experienced teachers who know your examination inside out." headingId="faculty-heading" />
            <div className="mt-10 flex flex-wrap justify-center gap-6">
              {faculty.map((f) => (
                <div key={f.id} className="w-full sm:w-[calc(50%-12px)] lg:w-[calc(25%-18px)]"><FacultyCard faculty={f} /></div>
              ))}
            </div>
          </section>
        )}
        <div className="mt-16">
          <SectionHeading title={why.title} description={why.description} />
          <div className="mt-10"><WhyChooseGrid items={why.items} /></div>
        </div>
        <div className="mt-14 text-center"><ButtonLink href="/courses" size="lg">Explore our courses</ButtonLink></div>
      </Container>
    </>
  );
}
