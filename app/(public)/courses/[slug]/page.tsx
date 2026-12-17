import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, Check, Clock, ShieldCheck } from "lucide-react";
import { Container } from "@/components/ui/container";
import { Badge } from "@/components/ui/badge";
import { ButtonLink, buttonClasses } from "@/components/ui/button";
import { FacultyCard } from "@/components/features/public/faculty-card";
import { JsonLd } from "@/components/seo/json-ld";
import { getCourse, listCourses } from "@/lib/content/catalog";
import { getSiteContent } from "@/lib/content/site-content";
import { discountPercent, formatDate, formatINR, formatValidity } from "@/lib/format";
import { buildMetadata, courseJsonLd } from "@/lib/seo";
import { buildWhatsAppLink, normalizeIndianNumber } from "@/lib/whatsapp";
import { Reveal } from "@/components/motion/motion";
import { WhatsAppIcon } from "@/components/brand/whatsapp-icon";

const PLACEHOLDER = "__placeholder__";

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
  if (!course) notFound();
  const whatsapp = await getSiteContent("whatsapp");
  const discount = discountPercent(course.price, course.mrp);
  const buyHref = `/student/checkout/${course.slug}`;

  return (
    <>
      <JsonLd data={courseJsonLd(course)} />
      <section data-surface="dark" className="hero-backdrop py-12 text-white sm:py-16">
        <Container>
          <nav aria-label="Breadcrumb" className="text-sm text-navy-200">
            <Link href="/courses" className="hover:text-gold-300">Courses</Link> /{" "}
            <Link href={`/exams/${course.category.slug}`} className="hover:text-gold-300">{course.category.shortName}</Link>
          </nav>
          <Badge tone="gold" className="mt-4">{course.category.name}</Badge>
          <h1 className="mt-3 max-w-3xl text-3xl font-extrabold text-white sm:text-4xl">{course.title}</h1>
          <p className="mt-4 max-w-2xl text-navy-100">{course.description}</p>
          <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm text-navy-100">
            <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-gold-300" />{formatValidity(course.validityDays)}</span>
            {course.durationText && <span className="inline-flex items-center gap-1.5"><Clock className="h-4 w-4 text-gold-300" />{course.durationText}</span>}
          </div>
        </Container>
      </section>

      <Container className="grid gap-10 py-12 lg:grid-cols-[1fr_360px]">
        <div className="space-y-12">
          {course.highlights.length > 0 && (
            <Reveal as="section">
              <h2 className="text-2xl font-bold sm:text-3xl">What you get</h2>
              <ul className="mt-5 grid gap-3 sm:grid-cols-2">
                {course.highlights.map((h) => (
                  <li key={h} className="flex gap-2 text-sm"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />{h}</li>
                ))}
              </ul>
            </Reveal>
          )}

          {course.subjects.length > 0 && (
            <Reveal as="section">
              <h2 className="text-2xl font-bold">Subjects covered</h2>
              <div className="mt-4 flex flex-wrap gap-2">
                {course.subjects.map((s) => <Badge key={s}>{s}</Badge>)}
              </div>
            </Reveal>
          )}

          {course.syllabus.length > 0 && (
            <Reveal as="section">
              <h2 className="text-2xl font-bold">Syllabus</h2>
              <div className="mt-5 divide-y divide-navy-100 rounded-2xl border border-navy-100">
                {course.syllabus.map((s) => (
                  <details key={s.title} className="group p-5">
                    <summary className="-m-5 flex min-h-14 list-none items-center justify-between p-5 font-semibold text-navy-900 transition-colors hover:text-gold-700 [&::-webkit-details-marker]:hidden">
                      {s.title}
                      <span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-full bg-gold-50 text-lg leading-none text-gold-700 transition duration-200 group-open:rotate-45 group-open:bg-gold-500 group-open:text-navy-950">+</span>
                    </summary>
                    <ul className="mt-8 list-disc space-y-1 pl-5 text-sm text-slate-600 marker:text-gold-500">
                      {s.items.map((i) => <li key={i}>{i}</li>)}
                    </ul>
                  </details>
                ))}
              </div>
            </Reveal>
          )}

          <Reveal as="section">
            <h2 className="text-2xl font-bold">Batches</h2>
            {course.openBatches.length === 0 ? (
              <p className="mt-3 text-sm text-slate-600">No batches are open right now. Send us an enquiry to be told when the next batch opens.</p>
            ) : (
              <ul className="mt-5 grid gap-3 sm:grid-cols-2">
                {course.openBatches.map((b) => (
                  <li key={b.id} className="rounded-xl border border-navy-100 border-l-4 border-l-gold-500 bg-white p-4">
                    <p className="font-semibold text-navy-900">{b.name}</p>
                    <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-slate-600">
                      <CalendarDays className="h-4 w-4 text-gold-700" /> Starts {formatDate(b.startDate)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Reveal>

          {course.faculty.length > 0 && (
            <Reveal as="section">
              <h2 className="text-2xl font-bold">Your faculty</h2>
              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                {course.faculty.map((f) => <FacultyCard key={f.id} faculty={f} variant="row" />)}
              </div>
            </Reveal>
          )}
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <Reveal from="right" delay={0.15} className="rounded-2xl border border-navy-100 bg-white p-6 shadow-xl shadow-navy-900/10 ring-1 ring-gold-100">
            {course.isFree ? (
              <p className="text-3xl font-extrabold text-emerald-700">Free</p>
            ) : (
              <div>
                <div className="flex items-baseline gap-3">
                  <span className="text-3xl font-extrabold text-navy-900">{formatINR(course.price)}</span>
                  {discount !== null && course.mrp !== null && <span className="text-lg text-slate-500 line-through">{formatINR(course.mrp)}</span>}
                </div>
                {discount !== null && <p className="mt-1 text-sm font-bold text-emerald-700">You save {discount}%</p>}
              </div>
            )}
            <p className="mt-3 text-sm text-slate-600">{formatValidity(course.validityDays)} from the date of activation.</p>
            <ButtonLink href={buyHref} size="lg" className="mt-6 w-full">Buy Now</ButtonLink>
            {normalizeIndianNumber(whatsapp.number) && (
              <a
                href={buildWhatsAppLink(whatsapp.number, `${whatsapp.messages.course} (${course.title})`)}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonClasses({ variant: "outline", size: "lg", className: "mt-3 w-full" })}
              >
                <WhatsAppIcon className="h-5 w-5 text-[#25D366]" /> Ask on WhatsApp
              </a>
            )}
            <p className="mt-4 text-xs text-slate-500">Pay online, or by bank transfer: contact us.</p>
          </Reveal>
        </aside>
      </Container>

      {/* Mobile buy bar: the sticky price card above sits below the fold on small screens */}
      <div data-mobile-cta className="fixed inset-x-0 bottom-0 z-40 border-t border-navy-100 bg-white/95 px-4 py-3 shadow-[0_-8px_24px_rgb(11_31_58/0.08)] backdrop-blur lg:hidden">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-4">
          <div className="min-w-0">
            {course.isFree ? (
              <p className="text-xl font-extrabold text-emerald-700">Free</p>
            ) : (
              <p className="flex items-baseline gap-2">
                <span className="text-xl font-extrabold text-navy-900">{formatINR(course.price)}</span>
                {discount !== null && course.mrp !== null && <span className="text-sm text-slate-500 line-through">{formatINR(course.mrp)}</span>}
              </p>
            )}
            <p className="truncate text-xs text-slate-600">{formatValidity(course.validityDays)}</p>
          </div>
          <ButtonLink href={buyHref} size="lg" className="shrink-0 px-8">Buy Now</ButtonLink>
        </div>
      </div>
    </>
  );
}
