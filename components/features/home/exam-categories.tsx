import Link from "next/link";
import { ArrowUpRight, MessageCircleQuestion } from "lucide-react";
import { Container } from "@/components/ui/container";
import { ExamIcon } from "@/components/features/public/exam-icon";
import { SectionTitle } from "@/components/public-ui/heading";
import { Stagger, StaggerItem } from "@/components/motion/motion";
import { cn } from "@/lib/utils";
import type { CourseSummary, ExamCategorySummary } from "@/lib/content/types";

function courseCount(n: number) {
  return n === 0 ? "Courses coming soon" : n === 1 ? "1 course" : `${n} courses`;
}

/** The first exam gets the large dark tile; the rest sit beside it, and a last tile helps people who aren't sure. */
export function ExamCategories({ categories, courses }: { categories: ExamCategorySummary[]; courses: CourseSummary[] }) {
  if (categories.length === 0) return null;
  const counts = new Map<string, number>();
  for (const c of courses) counts.set(c.category.slug, (counts.get(c.category.slug) ?? 0) + 1);
  const [lead, ...rest] = categories;
  return (
    <section className="bg-mist py-20 sm:py-28">
      <Container>
        <SectionTitle title="Courses & examinations" description="Choose your exam to see its courses, batches and free resources." />
        <Stagger className={cn("mt-12 grid gap-4 md:grid-cols-2 lg:grid-rows-2", rest.length > 1 && "lg:grid-cols-3")}>
          <StaggerItem className="md:col-span-2 lg:col-span-1 lg:row-span-2">
          <Link
            href={`/exams/${lead.slug}`}
            data-surface="dark"
            className="night grain group relative flex h-full min-h-72 flex-col overflow-hidden rounded-[28px] p-7 text-white transition duration-300 hover:-translate-y-1 sm:p-9"
          >
            <span className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-gold-300/15 text-gold-200 ring-1 ring-inset ring-gold-300/30">
              <ExamIcon slug={lead.slug} className="h-7 w-7" />
            </span>
            <span className="relative mt-auto pt-16">
              <span className="block text-sm text-gold-200">{courseCount(counts.get(lead.slug) ?? 0)}</span>
              <span className="mt-2 block font-display text-4xl font-bold leading-none sm:text-5xl">{lead.name}</span>
              <span className="mt-4 block max-w-sm text-[15px] leading-relaxed text-navy-100/75">{lead.description}</span>
              <span className="mt-6 inline-flex items-center gap-1.5 font-semibold text-gold-200">
                See courses <ArrowUpRight aria-hidden className="h-4 w-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </span>
            </span>
          </Link>
          </StaggerItem>
          {rest.map((c) => (
            <StaggerItem key={c.id}>
            <Link
              href={`/exams/${c.slug}`}
              className="group flex h-full flex-col rounded-[20px] border border-navy-100 bg-white p-6 transition duration-300 hover:-translate-y-1 hover:border-gold-300 hover:shadow-[0_24px_48px_-24px_rgb(11_31_58/0.35)]"
            >
              <span className="flex items-start justify-between gap-4">
                <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-navy-900 text-gold-200 transition group-hover:bg-gold-400 group-hover:text-night">
                  <ExamIcon slug={c.slug} className="h-6 w-6" />
                </span>
                <ArrowUpRight aria-hidden className="h-5 w-5 text-slate-400 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-navy-900" />
              </span>
              <span className="mt-6 font-display text-xl font-bold leading-snug text-navy-900">{c.name}</span>
              <span className="mt-2 line-clamp-2 text-[15px] leading-relaxed text-slate-600">{c.description}</span>
              <span className="mt-auto pt-4 text-sm font-semibold text-gold-700">{courseCount(counts.get(c.slug) ?? 0)}</span>
            </Link>
            </StaggerItem>
          ))}
          {rest.length % 2 === 1 && (
            <StaggerItem>
            <Link
              href="/#enquiry"
              className="group flex h-full flex-col justify-between rounded-[20px] bg-white p-6 ring-1 ring-inset ring-navy-100 transition hover:ring-gold-300"
            >
              <MessageCircleQuestion aria-hidden className="h-7 w-7 text-navy-700" />
              <span>
                <span className="block font-display text-xl font-bold text-navy-900">Not sure which exam fits you?</span>
                <span className="mt-2 block text-[15px] text-slate-600">Send us your details and we&rsquo;ll call you back to help you choose.</span>
                <span className="mt-4 inline-block text-sm font-semibold text-gold-700 underline-offset-4 group-hover:underline">Ask for a call back</span>
              </span>
            </Link>
            </StaggerItem>
          )}
        </Stagger>
      </Container>
    </section>
  );
}
