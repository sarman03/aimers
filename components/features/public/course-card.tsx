import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Clock, ShieldCheck } from "lucide-react";
import { ExamIcon } from "@/components/features/public/exam-icon";
import { discountPercent, formatINR, formatValidity } from "@/lib/format";
import type { CourseSummary } from "@/lib/content/types";

export function CourseCard({ course }: { course: CourseSummary }) {
  const discount = discountPercent(course.price, course.mrp);
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-gold-300 hover:shadow-xl hover:shadow-navy-900/10 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-navy-700">
      <div aria-hidden className="hero-backdrop relative flex h-32 items-center justify-between overflow-hidden px-5">
        {course.thumbnail && (
          <>
            <Image src={course.thumbnail} alt="" fill sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" className="object-cover" />
            <span className="absolute inset-0 bg-gradient-to-r from-navy-950/85 via-navy-950/50 to-transparent" />
          </>
        )}
        <span className="relative min-w-0"><span className="block text-[11px] font-bold uppercase tracking-[0.18em] text-gold-300">Course</span><span className="block truncate font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">{course.category.shortName}</span></span>
        <span className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-gold-300 ring-1 ring-white/15 transition duration-300 group-hover:scale-105 group-hover:bg-gold-500 group-hover:text-navy-950">
          <ExamIcon slug={course.category.slug} className="h-7 w-7" />
        </span>
      </div>
      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-lg font-bold leading-snug">
          <Link href={`/courses/${course.slug}`} className="after:absolute after:inset-0 focus-visible:outline-none">
            <span className="relative">{course.title}</span>
          </Link>
        </h3>
        <p className="mt-2 line-clamp-2 text-sm text-slate-600">{course.description}</p>
        <div className="mb-5 mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs font-medium text-slate-600">
          <span className="inline-flex items-center gap-1"><ShieldCheck className="h-3.5 w-3.5 text-gold-700" />{formatValidity(course.validityDays)}</span>
          {course.durationText && (
            <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5 text-gold-700" />{course.durationText}</span>
          )}
        </div>
        <div className="mt-auto flex items-end justify-between border-t border-navy-50 pt-4">
          <div>
            {course.isFree ? (
              <span className="text-xl font-extrabold text-emerald-700">Free</span>
            ) : (
              <div className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-xl font-extrabold text-navy-900">{formatINR(course.price)}</span>
                {discount !== null && course.mrp !== null && (
                  <>
                    <span className="text-sm text-slate-500 line-through">{formatINR(course.mrp)}</span>
                    <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-xs font-bold text-emerald-700">{discount}% off</span>
                  </>
                )}
              </div>
            )}
          </div>
          <span className="inline-flex items-center gap-1 text-sm font-semibold text-gold-700 transition-all group-hover:gap-2">
            View <ArrowRight className="h-4 w-4" />
          </span>
        </div>
      </div>
    </article>
  );
}
