import { CalendarClock, ClipboardList, FileClock, Layers, Timer, TrendingUp } from "lucide-react";
import { PageHero } from "@/components/ui/page-hero";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { ButtonLink } from "@/components/ui/button";
import { FreeResourceCard } from "@/components/features/public/free-resource-card";
import { listFreeResources } from "@/lib/content/resources";
import { buildMetadata } from "@/lib/seo";
import { Reveal, Stagger, StaggerItem } from "@/components/motion/motion";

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
  { icon: TrendingUp, title: "Instant results & analysis", body: "See your score immediately, with subject- and chapter-wise insights." },
];

const STEPS = ["Enrol in a course", "Open Tests on your dashboard", "Attempt in a real exam-style interface", "Get your score and analysis instantly"];

export default async function TestSeriesPage() {
  const samples = await listFreeResources({ type: "sample_test" });
  return (
    <>
      <PageHero eyebrow="Practice that pays off" title="Online test series" description="An exam engine built into Aimers: timer, question palette, mark-for-review and instant results." />
      <Container className="py-14">
        <Stagger className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {TYPES.map(({ icon: Icon, title, body }) => (
            <StaggerItem key={title} className="rounded-2xl border border-navy-100 p-6">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy-900 text-gold-300"><Icon className="h-5 w-5" /></span>
              <h2 className="mt-4 text-lg font-bold">{title}</h2>
              <p className="mt-1.5 text-sm text-slate-600">{body}</p>
            </StaggerItem>
          ))}
        </Stagger>
        <section className="mt-16">
          <SectionHeading title="How it works" />
          <Stagger as="ol" step={0.12} className="mx-auto mt-8 grid max-w-4xl gap-4 sm:grid-cols-4">
            {STEPS.map((s, i) => (
              <StaggerItem as="li" key={s} className="rounded-2xl bg-navy-50 p-5 text-center">
                <span className="mx-auto flex h-9 w-9 items-center justify-center rounded-full bg-gold-500 font-bold text-navy-950">{i + 1}</span>
                <p className="mt-3 text-sm font-medium text-navy-900">{s}</p>
              </StaggerItem>
            ))}
          </Stagger>
        </section>
        {samples.length > 0 && (
          <section className="mt-16">
            <Reveal><h2 className="text-2xl font-bold">Free sample tests</h2></Reveal>
            <Stagger className="mt-5 grid gap-5 md:grid-cols-2">{samples.map((r) => <StaggerItem key={r.id} className="h-full"><FreeResourceCard r={r} /></StaggerItem>)}</Stagger>
          </section>
        )}
        <Reveal className="mt-14 text-center"><ButtonLink href="/courses" size="lg">Find a course with test series</ButtonLink></Reveal>
      </Container>
    </>
  );
}
