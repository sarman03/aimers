import Image from "next/image";
import Link from "next/link";
import { ArrowRight, CalendarClock, ShieldCheck } from "lucide-react";
import { ExamIcon } from "@/components/features/public/exam-icon";
import { discountPercent, formatINR, formatValidity } from "@/lib/format";
import type { CourseSummary } from "@/lib/content/types";

export function CourseCard({ course }: { course: CourseSummary }) {
  const discount = discountPercent(course.price, course.mrp);
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-[20px] border border-navy-100 bg-white transition duration-300 hover:-translate-y-1 hover:border-gold-300 hover:shadow-[0_28px_56px_-28px_rgb(11_31_58/0.4)] has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-navy-700">
      <div aria-hidden className="night relative flex h-28 items-end justify-between overflow-hidden px-5 pb-4">
        {course.thumbnail && (
          <>
            <Image src={course.thumbnail} alt="" fill sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" className="object-cover" />
            <span className="absolute inset-0 bg-gradient-to-t from-night via-night/60 to-night/10" />
          </>
        )}
        <span className="pointer-events-none absolute -right-2 -top-4 select-none whitespace-nowrap font-display text-[5rem] font-extrabold leading-none text-white/[0.05]">{course.category.shortName}</span>
        <span className="relative inline-flex items-center gap-2 rounded-full bg-white/10 py-1 pl-1 pr-3 text-[13px] font-semibold text-white ring-1 ring-inset ring-white/15 backdrop-blur">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gold-300 text-night">
            <ExamIcon slug={course.category.slug} className="h-3.5 w-3.5" />
          </span>
          {course.category.shortName}
        </span>
        {discount !== null && !course.isFree && (
          <span className="relative rounded-full bg-emerald-400/15 px-2.5 py-1 text-[13px] font-semibold text-emerald-300 ring-1 ring-inset ring-emerald-300/30">{discount}% off</span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <h3 className="font-display text-xl font-bold leading-snug text-navy-900">
          <Link href={`/courses/${course.slug}`} className="after:absolute after:inset-0 focus-visible:outline-none">
            <span className="relative">{course.title}</span>
          </Link>
        </h3>
        <p className="mt-2 line-clamp-2 text-[15px] leading-relaxed text-slate-600">{course.description}</p>
        <ul className="mb-6 mt-4 flex flex-wrap gap-2 text-[13px] font-medium text-slate-600">
          <li className="inline-flex items-center gap-1.5 rounded-full bg-mist px-2.5 py-1"><ShieldCheck aria-hidden className="h-3.5 w-3.5 text-navy-700" />{formatValidity(course.validityDays)}</li>
          {course.durationText && (
            <li className="inline-flex items-center gap-1.5 rounded-full bg-mist px-2.5 py-1"><CalendarClock aria-hidden className="h-3.5 w-3.5 text-navy-700" />{course.durationText}</li>
          )}
        </ul>
        <div className="mt-auto flex items-end justify-between gap-3 border-t border-navy-100/70 pt-4">
          {course.isFree ? (
            <span className="font-display text-2xl font-bold text-emerald-700">Free</span>
          ) : (
            <span className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-display text-2xl font-bold text-navy-900">{formatINR(course.price)}</span>
              {discount !== null && course.mrp !== null && <span className="text-sm text-slate-500 line-through">{formatINR(course.mrp)}</span>}
            </span>
          )}
          <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-navy-900 text-white transition duration-300 group-hover:bg-gold-400 group-hover:text-night">
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </span>
        </div>
      </div>
    </article>
  );
}
