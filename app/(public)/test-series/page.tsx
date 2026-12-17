import { CalendarClock, ClipboardList, FileClock, Layers, Timer, TrendingUp } from "lucide-react";
import { PageHero } from "@/components/ui/page-hero";
import { Container } from "@/components/ui/container";
import { Stagger, StaggerItem } from "@/components/motion/motion";
import { SectionTitle } from "@/components/public-ui/heading";
import { FeatureGrid } from "@/components/public-ui/feature-grid";
import { FreeResourceCard } from "@/components/features/public/free-resource-card";
import { listFreeResources } from "@/lib/content/resources";
import { buildMetadata } from "@/lib/seo";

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
      <PageHero title="Online test series" description="An exam engine built into Aimers: timer, question palette, mark-for-review and instant results." />
      <Container className="py-16 sm:py-20">
        <SectionTitle title="Every kind of test you need" />
        <div className="mt-10"><FeatureGrid items={TYPES} /></div>
      </Container>

      <section className="bg-mist py-20 sm:py-24">
        <Container>
          <SectionTitle title="How it works" description="From enrolment to your analysis in four steps." />
          <Stagger as="ol" step={0.12} className="relative mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
            <span aria-hidden className="absolute left-6 right-[calc(25%-2.625rem)] top-6 hidden h-px bg-navy-200 lg:block" />
            {STEPS.map((s, i) => (
              <StaggerItem as="li" key={s} className="relative">
                <span className="gold-fill relative flex h-12 w-12 items-center justify-center rounded-full font-display text-lg font-bold text-night ring-8 ring-mist">{i + 1}</span>
                <p className="mt-5 font-display text-xl font-bold leading-snug text-navy-900">{s}</p>
              </StaggerItem>
            ))}
          </Stagger>
        </Container>
      </section>

      {samples.length > 0 && (
        <Container className="py-20 sm:py-24">
          <SectionTitle title="Free sample tests" description="Try a test before you enrol." />
          <Stagger className="mt-8 grid gap-4 md:grid-cols-2">{samples.map((r) => <StaggerItem key={r.id} className="h-full"><FreeResourceCard r={r} /></StaggerItem>)}</Stagger>
        </Container>
      )}
    </>
  );
}
