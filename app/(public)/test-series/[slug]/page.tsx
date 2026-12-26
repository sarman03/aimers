import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Check, ClipboardList, Lock, ShieldCheck } from "lucide-react";
import { Container } from "@/components/ui/container";
import { PageHero } from "@/components/ui/page-hero";
import { buttonClasses } from "@/components/ui/button";
import { EnrolButton } from "@/components/features/enrol/enrol-button";
import { JoinSteps } from "@/components/features/enrol/join-steps";
import { SubjectList, SyllabusList } from "@/components/features/public/course-content";
import { ExamPattern } from "@/components/features/public/exam-pattern";
import { ExamIcon } from "@/components/features/public/exam-icon";
import { testCountText } from "@/components/features/public/test-series-card";
import { SeriesScheduleView } from "@/components/exams/series-schedule";
import { Reveal } from "@/components/motion/motion";
import { ScheduleView } from "@/components/plan/schedule-view";
import { getCourse } from "@/lib/content/catalog";
import { publicSchedule } from "@/lib/content/schedule";
import { getSiteContent } from "@/lib/content/site-content";
import { getTestSeries, listTestSeries, type SeriesTest } from "@/lib/content/test-series";
import { patternsForExam } from "@/lib/exams/patterns";
import { formatDate, formatValidity } from "@/lib/format";
import { buildMetadata } from "@/lib/seo";
import { buildWhatsAppLink, normalizeIndianNumber } from "@/lib/whatsapp";

const PLACEHOLDER = "__placeholder__";
const H2 = "font-display text-2xl font-bold text-navy-900 sm:text-3xl";

// Blocking route: the page must resolve the slug before responding so unknown slugs return a real 404 status.
export const instant = false;

export async function generateStaticParams() {
  const series = await listTestSeries();
  return series.length > 0 ? series.map((s) => ({ slug: s.slug })) : [{ slug: PLACEHOLDER }];
}

export async function generateMetadata({ params }: PageProps<"/test-series/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const series = slug === PLACEHOLDER ? null : await getTestSeries(slug);
  if (!series) return buildMetadata({ title: "Test series not found", path: `/test-series/${slug}`, noIndex: true });
  return buildMetadata({ title: series.title, description: series.description, path: `/test-series/${series.slug}` });
}

function TestRow({ t }: { t: SeriesTest }) {
  return (
    <li className="flex items-center justify-between gap-4 px-5 py-4 sm:px-6">
      <div className="min-w-0">
        <p className="font-semibold text-navy-900 [overflow-wrap:anywhere]">{t.title}</p>
        <p className="mt-0.5 text-sm text-slate-600">
          {t.questions} {t.questions === 1 ? "question" : "questions"} · {t.durationMin} minutes{t.opensAt && ` · Opens ${formatDate(t.opensAt)}`}
        </p>
      </div>
      {t.isFree ? (
        <Link href={`/student/tests/${t.id}`} className="inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-semibold text-emerald-700 underline-offset-4 hover:underline">
          Take it free<span className="sr-only">: {t.title}</span><ArrowRight aria-hidden className="h-4 w-4" />
        </Link>
      ) : (
        <span className="shrink-0 text-slate-400"><Lock aria-hidden className="h-4 w-4" /><span className="sr-only">Opens when you enrol</span></span>
      )}
    </li>
  );
}

export default async function TestSeriesDetailPage({ params }: PageProps<"/test-series/[slug]">) {
  const { slug } = await params;
  const series = slug === PLACEHOLDER ? null : await getTestSeries(slug);
  if (!series) notFound();
  // The tests follow the course that includes them, so its subjects and syllabus are the series' too.
  const courseSlug = series.includedIn[0]?.slug;
  const [whatsapp, schedule, course] = await Promise.all([getSiteContent("whatsapp"), publicSchedule(series.id), courseSlug ? getCourse(courseSlug) : null]);
  const patterns = patternsForExam(series.category.slug);
  const hasSchedule = schedule.entries.length > 0 || series.schedule !== null;

  return (
    <>
      <PageHero title={series.title} description={series.description} crumbs={[{ label: "Test series", href: "/test-series" }, { label: series.category.shortName, href: `/exams/${series.category.slug}` }]}>
        <p className="inline-flex items-center gap-2 rounded-full bg-white/[0.07] py-1.5 pl-1.5 pr-3.5 text-sm font-medium text-white ring-1 ring-inset ring-white/10">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gold-300/15 text-gold-200"><ExamIcon slug={series.category.slug} className="h-3.5 w-3.5" /></span>
          {series.category.name}
        </p>
      </PageHero>

      <Container className="grid gap-10 py-14 sm:py-20 lg:grid-cols-[1fr_380px] lg:gap-14">
        <div className="min-w-0 space-y-16">
          {series.highlights.length > 0 && (
            <Reveal as="section">
              <h2 className={H2}>What you get</h2>
              <ul className="mt-6 grid gap-3 rounded-[28px] bg-mist p-6 sm:grid-cols-2 sm:p-8">
                {series.highlights.map((h) => (
                  <li key={h} className="flex gap-3 text-[15px] leading-relaxed text-slate-700">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-gold-300/30 text-gold-700"><Check aria-hidden className="h-3 w-3" /></span>
                    {h}
                  </li>
                ))}
              </ul>
            </Reveal>
          )}

          {(series.groups.length > 0 || !hasSchedule) && (
            <Reveal as="section">
              <h2 className={H2}>Tests in this series</h2>
              {series.groups.length === 0 ? (
                <p className="mt-4 text-[15px] text-slate-600">Tests are being added. Once you enrol, each new test appears on your dashboard by itself.</p>
              ) : (
                <>
                  <p className="mt-3 text-[15px] text-slate-600">All tests open when you enrol{series.groups.some((g) => g.tests.some((t) => t.opensAt)) && ", or on the date shown"}. New tests appear on your dashboard by themselves.</p>
                  {series.groups.map((g) => (
                    <div key={g.title} className="mt-8">
                      <h3 className="font-display text-lg font-bold text-navy-900">{g.title} <span className="font-sans text-sm font-medium text-slate-600">({g.tests.length})</span></h3>
                      <ul className="mt-3 divide-y divide-navy-100 rounded-[20px] border border-navy-100 bg-white">{g.tests.map((t) => <TestRow key={t.id} t={t} />)}</ul>
                    </div>
                  ))}
                </>
              )}
            </Reveal>
          )}

          {hasSchedule && (
            <section>
              <h2 className={H2}>Test schedule</h2>
              <p className="mt-3 text-[15px] text-slate-600">Each test opens on your dashboard on its date. All times are India time. Dates can change; your dashboard always has the latest.</p>
              {schedule.entries.length > 0 && <div className="mt-6"><ScheduleView schedule={schedule} /></div>}
              {series.schedule && <div className="mt-6"><SeriesScheduleView title={series.title} schedule={series.schedule} /></div>}
            </section>
          )}

          {patterns.length > 0 && (
            <Reveal as="section">
              <h2 className={H2}>Full test pattern</h2>
              <p className="mt-3 text-[15px] text-slate-600">Chapter-wise tests are shorter, and each one shows its questions, marks and time before you start.</p>
              <ExamPattern patterns={patterns} />
            </Reveal>
          )}

          {course && course.subjects.length > 0 && (
            <Reveal as="section">
              <h2 className={H2}>Subjects covered</h2>
              <SubjectList subjects={course.subjects} />
            </Reveal>
          )}

          {course && course.syllabus.length > 0 && (
            <Reveal as="section">
              <h2 className={H2}>Syllabus</h2>
              <SyllabusList syllabus={course.syllabus} />
            </Reveal>
          )}

          {series.includedIn.length > 0 && (
            <Reveal as="section">
              <h2 className={H2}>Want classes too?</h2>
              <p className="mt-3 text-[15px] text-slate-600">This test series is already included in:</p>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                {series.includedIn.map((c) => (
                  <li key={c.slug}>
                    <Link href={`/courses/${c.slug}`} className="flex h-full min-h-14 items-center justify-between gap-3 rounded-[20px] border border-navy-100 bg-white p-5 font-semibold text-navy-900 transition hover:border-gold-300">
                      {c.title}<ArrowRight aria-hidden className="h-4 w-4 shrink-0 text-gold-700" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Reveal>
          )}
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <Reveal from="right" delay={0.15} className="overflow-hidden rounded-[28px] bg-white shadow-[0_32px_64px_-36px_rgb(11_31_58/0.5)] ring-1 ring-inset ring-navy-100">
            {series.thumbnail && (
              <div className="relative aspect-video bg-night">
                <Image src={series.thumbnail} alt={`${series.title} banner`} fill sizes="(min-width: 1024px) 380px, 100vw" className="object-cover" priority />
              </div>
            )}
            <div data-surface="dark" className="night grain relative px-6 pb-6 pt-7 text-white">
              <p className="relative font-display text-2xl font-extrabold text-white">Test series only</p>
              <p className="relative mt-2 inline-flex items-center gap-2 rounded-full bg-gold-300/15 px-3 py-1 text-sm font-semibold text-gold-200"><ClipboardList aria-hidden className="h-4 w-4" />{testCountText(series)}</p>
            </div>
            <div className="p-6">
              <p className="flex items-center gap-2 text-[15px] text-slate-600"><ShieldCheck aria-hidden className="h-4 w-4 text-gold-700" />{formatValidity(series.validityDays)} from the date of activation.</p>
              <JoinSteps series className="mt-5 border-t border-navy-100 pt-5" />
              <EnrolButton slug={series.slug} series className="mt-6 h-13 w-full" />
              {normalizeIndianNumber(whatsapp.number) && (
                <a
                  href={buildWhatsAppLink(whatsapp.number, `Hello Aimers, I have a question about a test series. (${series.title})`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonClasses({ variant: "outline", size: "lg", className: "mt-3 w-full" })}
                >
                  Ask a question first
                </a>
              )}
            </div>
          </Reveal>
        </aside>
      </Container>

      {/* Mobile enrol bar: the enrol card above sits below the fold on small screens */}
      <div data-mobile-cta className="fixed inset-x-0 bottom-0 z-40 border-t border-navy-100 bg-white/95 px-4 py-3 shadow-[0_-8px_24px_rgb(11_31_58/0.08)] backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="truncate font-display text-base font-bold text-navy-900">{series.title}</p>
            <p className="truncate text-xs text-slate-600">{testCountText(series)} · {formatValidity(series.validityDays)}</p>
          </div>
          <EnrolButton slug={series.slug} series className="shrink-0 px-8" />
        </div>
      </div>
    </>
  );
}
