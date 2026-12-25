import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowRight, CalendarDays, Check, Plus, ShieldCheck } from "lucide-react";
import { Container } from "@/components/ui/container";
import { PageHero } from "@/components/ui/page-hero";
import { ExamIcon } from "@/components/features/public/exam-icon";
import { buttonClasses } from "@/components/ui/button";
import { EnrolButton } from "@/components/features/enrol/enrol-button";
import { JoinSteps } from "@/components/features/enrol/join-steps";
import { FacultyCard } from "@/components/features/public/faculty-card";
import { testCountText } from "@/components/features/public/test-series-card";
import { JsonLd } from "@/components/seo/json-ld";
import { getCourse, listCourses } from "@/lib/content/catalog";
import { SeriesScheduleView } from "@/components/exams/series-schedule";
import { PublicScheduleList } from "@/components/features/schedule/public-schedule";
import { publicSchedule } from "@/lib/content/schedule";
import { getSiteContent } from "@/lib/content/site-content";
import { getTestSeries, listTestSeries } from "@/lib/content/test-series";
import { formatDate, formatValidity } from "@/lib/format";
import { buildMetadata, courseJsonLd } from "@/lib/seo";
import { buildWhatsAppLink, normalizeIndianNumber } from "@/lib/whatsapp";
import { Reveal } from "@/components/motion/motion";

const PLACEHOLDER = "__placeholder__";
const H2 = "font-display text-2xl font-bold text-navy-900 sm:text-3xl";

// Blocking route: the page must resolve the slug before responding so unknown slugs return a real 404 status.
export const instant = false;

export async function generateStaticParams() {
  const courses = await listCourses();
  return courses.length > 0 ? courses.map((c) => ({ slug: c.slug })) : [{ slug: PLACEHOLDER }];
}

export async function generateMetadata({ params }: PageProps<"/courses/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const course = slug === PLACEHOLDER ? null : await getCourse(slug);
  if (!course) return buildMetadata({ title: "Course not found", path: `/courses/${slug}`, noIndex: true });
  return buildMetadata({ title: course.title, description: course.description, path: `/courses/${course.slug}` });
}

export default async function CourseDetailPage({ params }: PageProps<"/courses/[slug]">) {
  const { slug } = await params;
  const course = slug === PLACEHOLDER ? null : await getCourse(slug);
  if (!course) {
    // Both kinds share one set of addresses, so a series opened here still finds its page.
    if (slug !== PLACEHOLDER && (await getTestSeries(slug))) redirect(`/test-series/${slug}`);
    notFound();
  }
  const [whatsapp, series, schedule] = await Promise.all([getSiteContent("whatsapp"), listTestSeries({ courseId: course.id }), publicSchedule(course.id)]);
  const nextBatch = course.openBatches[0];

  return (
    <>
      <JsonLd data={courseJsonLd(course)} />
      <PageHero
        title={course.title}
        description={course.description}
        crumbs={[{ label: "Courses", href: "/courses" }, { label: course.category.shortName, href: `/exams/${course.category.slug}` }]}
      >
        <ul className="flex flex-wrap gap-2 text-sm">
          <li className="inline-flex items-center gap-2 rounded-full bg-white/[0.07] py-1.5 pl-1.5 pr-3.5 font-medium text-white ring-1 ring-inset ring-white/10">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gold-300/15 text-gold-200"><ExamIcon slug={course.category.slug} className="h-3.5 w-3.5" /></span>
            {course.category.name}
          </li>
        </ul>
      </PageHero>

      <Container className="grid gap-10 py-14 sm:py-20 lg:grid-cols-[1fr_380px] lg:gap-14">
        <div className="min-w-0 space-y-16">
          {course.highlights.length > 0 && (
            <Reveal as="section">
              <h2 className={H2}>What you get</h2>
              <ul className="mt-6 grid gap-3 rounded-[28px] bg-mist p-6 sm:grid-cols-2 sm:p-8">
                {course.highlights.map((h) => (
                  <li key={h} className="flex gap-3 text-[15px] leading-relaxed text-slate-700">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-gold-300/30 text-gold-700"><Check aria-hidden className="h-3 w-3" /></span>
                    {h}
                  </li>
                ))}
              </ul>
            </Reveal>
          )}

          {series.length > 0 && (
            <Reveal as="section">
              <h2 className={H2}>Test series included</h2>
              <ul className="mt-6 grid gap-3 sm:grid-cols-2">
                {series.map((s) => (
                  <li key={s.id}>
                    <Link href={`/test-series/${s.slug}`} className="flex h-full items-center justify-between gap-3 rounded-[20px] border border-navy-100 bg-white p-5 transition hover:border-gold-300">
                      <span>
                        <span className="block font-display text-lg font-bold text-navy-900">{s.title}</span>
                        <span className="block text-sm text-slate-600">{testCountText(s.testCount)}, at no extra cost</span>
                      </span>
                      <ArrowRight aria-hidden className="h-4 w-4 shrink-0 text-gold-700" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Reveal>
          )}

          {course.subjects.length > 0 && (
            <Reveal as="section">
              <h2 className={H2}>Subjects covered</h2>
              <ul className="mt-5 flex flex-wrap gap-2">
                {course.subjects.map((s) => (
                  <li key={s} className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-navy-900 ring-1 ring-inset ring-navy-100">{s}</li>
                ))}
              </ul>
            </Reveal>
          )}

          {course.syllabus.length > 0 && (
            <Reveal as="section">
              <h2 className={H2}>Syllabus</h2>
              <div className="mt-6 divide-y divide-navy-100 rounded-[20px] bg-white px-5 ring-1 ring-inset ring-navy-100 sm:px-7">
                {course.syllabus.map((s) => (
                  <details key={s.title} className="group py-1">
                    <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 font-display text-lg font-semibold text-navy-900 [&::-webkit-details-marker]:hidden">
                      {s.title}
                      <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-mist text-navy-700 transition-transform duration-300 group-open:rotate-45">
                        <Plus className="h-4 w-4" />
                      </span>
                    </summary>
                    <ul className="grid gap-1.5 pb-5 pl-1 text-[15px] text-slate-600 sm:grid-cols-2">
                      {s.items.map((i, n) => (
                        <li key={n} className="flex gap-2.5"><span aria-hidden className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gold-500" />{i}</li>
                      ))}
                    </ul>
                  </details>
                ))}
              </div>
            </Reveal>
          )}

          <Reveal as="section">
            <h2 className={H2}>Batches</h2>
            {course.openBatches.length === 0 ? (
              <p className="mt-4 text-[15px] text-slate-600">No batches are open right now. Send us an enquiry to be told when the next batch opens.</p>
            ) : (
              <ul className="mt-6 grid gap-3 sm:grid-cols-2">
                {course.openBatches.map((b) => (
                  <li key={b.id} className="flex items-center gap-4 rounded-[20px] border border-navy-100 bg-white p-5">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-gold-200"><CalendarDays aria-hidden className="h-5 w-5" /></span>
                    <span>
                      <span className="block font-display text-lg font-bold text-navy-900">{b.name}</span>
                      <span className="block text-sm text-slate-600">Starts {formatDate(b.startDate)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Reveal>

          {(schedule.entries.length > 0 || course.schedulePictures) && (
            <section>
              <h2 className={H2}>Class schedule</h2>
              <p className="mt-3 text-[15px] text-slate-600">All times are India time. Times can change; your dashboard always has the latest.</p>
              {schedule.entries.length > 0 && <div className="mt-6"><PublicScheduleList schedule={schedule} /></div>}
              {course.schedulePictures && <div className="mt-8"><SeriesScheduleView title={course.title} schedule={course.schedulePictures} /></div>}
            </section>
          )}

          {course.faculty.length > 0 && (
            <Reveal as="section">
              <h2 className={H2}>Your faculty</h2>
              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                {course.faculty.map((f) => {
                  // Only what they teach in this course: someone may teach more subjects elsewhere.
                  const here = f.subjectsAtAimers.filter((s) => course.subjects.includes(s));
                  return <FacultyCard key={f.id} faculty={{ ...f, subjectsAtAimers: here.length > 0 ? here : f.subjectsAtAimers }} variant="row" />;
                })}
              </div>
            </Reveal>
          )}
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <Reveal from="right" delay={0.15} className="overflow-hidden rounded-[28px] bg-white shadow-[0_32px_64px_-36px_rgb(11_31_58/0.5)] ring-1 ring-inset ring-navy-100">
            {course.thumbnail && (
              <div className="relative aspect-video bg-night">
                <Image src={course.thumbnail} alt={`${course.title} poster`} fill sizes="(min-width: 1024px) 380px, 100vw" className="object-cover" priority />
              </div>
            )}
            <div data-surface="dark" className="night grain relative px-6 pb-6 pt-7 text-white">
              <div className="relative">
                {nextBatch ? (
                  <>
                    <p className="font-display text-3xl font-extrabold text-white">{nextBatch.name}</p>
                    <p className="mt-2 inline-flex items-center gap-2 rounded-full bg-gold-300/15 px-3 py-1 text-sm font-semibold text-gold-200"><CalendarDays aria-hidden className="h-4 w-4" />Starts {formatDate(nextBatch.startDate)}</p>
                  </>
                ) : (
                  <p className="font-display text-2xl font-extrabold text-white">Next batch opening soon</p>
                )}
              </div>
            </div>
            <div className="p-6">
              <p className="flex items-center gap-2 text-[15px] text-slate-600"><ShieldCheck aria-hidden className="h-4 w-4 text-gold-700" />{formatValidity(course.validityDays)} from the date of activation.</p>
              <JoinSteps className="mt-5 border-t border-navy-100 pt-5" />
              <EnrolButton slug={course.slug} className="mt-6 h-13 w-full" />
              {normalizeIndianNumber(whatsapp.number) && (
                <a
                  href={buildWhatsAppLink(whatsapp.number, `${whatsapp.messages.course} (${course.title})`)}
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

      {/* Mobile enrol bar: the sticky enrol card above sits below the fold on small screens */}
      <div data-mobile-cta className="fixed inset-x-0 bottom-0 z-40 border-t border-navy-100 bg-white/95 px-4 py-3 shadow-[0_-8px_24px_rgb(11_31_58/0.08)] backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="truncate font-display text-base font-bold text-navy-900">{nextBatch?.name ?? course.title}</p>
            <p className="truncate text-xs text-slate-600">{nextBatch ? `Starts ${formatDate(nextBatch.startDate)}` : formatValidity(course.validityDays)}</p>
          </div>
          <EnrolButton slug={course.slug} className="shrink-0 px-8" />
        </div>
      </div>
    </>
  );
}
