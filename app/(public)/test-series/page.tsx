import { CalendarClock, ClipboardList, FileClock, Layers, Timer, TrendingUp } from "lucide-react";
import { PageHero } from "@/components/ui/page-hero";
import { Container } from "@/components/ui/container";
import { Stagger, StaggerItem } from "@/components/motion/motion";
import { SectionTitle } from "@/components/public-ui/heading";
import { FeatureGrid } from "@/components/public-ui/feature-grid";
import { FreeResourceCard } from "@/components/features/public/free-resource-card";
import { SeriesOrCourse } from "@/components/features/public/series-or-course";
import { TestSeriesCard } from "@/components/features/public/test-series-card";
import { WhatsAppIcon } from "@/components/brand/whatsapp-icon";
import { ButtonLink, buttonClasses } from "@/components/ui/button";
import { listFreeResources } from "@/lib/content/resources";
import { getSiteContent } from "@/lib/content/site-content";
import { listTestSeries } from "@/lib/content/test-series";
import { buildMetadata } from "@/lib/seo";
import { buildWhatsAppLink, normalizeIndianNumber } from "@/lib/whatsapp";

export const metadata = buildMetadata({
  title: "Online Test Series",
  description: "Scheduled live tests, chapter-wise practice and full-length tests for PAU CET, BSET and PPMET in a real exam interface. Take the test series alone or with a course.",
  path: "/test-series",
});

const TYPES = [
  { icon: CalendarClock, title: "Scheduled live tests", body: "Take the same test as your whole batch at a fixed time, just like the real exam." },
  { icon: ClipboardList, title: "Practice tests", body: "Attempt practice tests any time, at your own pace." },
  { icon: Layers, title: "Chapter, topic & subject tests", body: "Target exactly the areas you are working on." },
  { icon: Timer, title: "Full-length tests", body: "Build speed and stamina under real exam timing." },
  { icon: FileClock, title: "Previous-year papers", body: "Practise with real questions from past examinations." },
  { icon: TrendingUp, title: "Instant results & analysis", body: "See your score immediately, with subject- and chapter-wise insights." },
];

const STEPS = ["Choose a test series or a course", "Open Tests on your dashboard", "Attempt in a real exam-style interface", "Get your score and analysis instantly"];

export default async function TestSeriesPage() {
  const [series, samples, whatsapp] = await Promise.all([listTestSeries(), listFreeResources({ type: "sample_test" }), getSiteContent("whatsapp")]);
  return (
    <>
      <PageHero title="Online test series" description="An exam engine built into Aimers: timer, question palette, mark-for-review and instant results. Take it on its own, or get it with a course." />
      <Container className="py-16 sm:py-20">
        <SectionTitle title="Choose your test series" description={series.length > 0 ? "Practise for your exam without joining the classes. Our team tells you the fee on WhatsApp before you pay." : undefined} />
        {series.length > 0 ? (
          <Stagger className="mt-8 grid gap-5 md:grid-cols-2">{series.map((s) => <StaggerItem key={s.id} className="h-full"><TestSeriesCard s={s} /></StaggerItem>)}</Stagger>
        ) : (
          <div className="mt-6 rounded-[20px] bg-mist p-6 sm:p-8">
            <p className="font-display text-xl font-bold text-navy-900">Our test series opens soon</p>
            <p className="mt-1.5 text-[15px] text-slate-600">Message us and we&rsquo;ll tell you when you can join.</p>
            {normalizeIndianNumber(whatsapp.number) ? (
              <a href={buildWhatsAppLink(whatsapp.number, "Hello Aimers, please tell me when the test series opens.")} target="_blank" rel="noopener noreferrer" className={buttonClasses({ variant: "cta", size: "lg", className: "mt-5" })}>
                <WhatsAppIcon className="h-5 w-5" /> Ask on WhatsApp
              </a>
            ) : (
              <ButtonLink href="/contact" variant="cta" size="lg" className="mt-5">Contact us</ButtonLink>
            )}
          </div>
        )}
      </Container>

      <section className="bg-mist py-16 sm:py-20"><Container><SeriesOrCourse /></Container></section>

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
