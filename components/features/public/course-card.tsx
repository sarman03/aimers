import Image from "next/image";
import Link from "next/link";
import { ArrowRight, CalendarClock, ShieldCheck } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";
import { ExamIcon } from "@/components/features/public/exam-icon";
import { formatValidity } from "@/lib/format";
import type { CourseSummary } from "@/lib/content/types";

export function CourseCard({ course }: { course: CourseSummary }) {
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-[20px] border border-navy-100 bg-white transition duration-300 hover:-translate-y-1 hover:border-gold-300 hover:shadow-[0_28px_56px_-28px_rgb(11_31_58/0.4)] has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-navy-700">
      {course.thumbnail ? (
        // Posters carry their own text, so show the whole 16:9 image with nothing on top of it.
        <div className="relative aspect-video overflow-hidden bg-night">
          <Image src={course.thumbnail} alt="" fill sizes="(min-width: 640px) 50vw, 100vw" className="object-cover transition duration-500 group-hover:scale-[1.02]" />
        </div>
      ) : (
        <div aria-hidden className="night relative flex h-28 items-end justify-between overflow-hidden px-5 pb-4">
          <span className="pointer-events-none absolute -right-2 -top-4 select-none whitespace-nowrap font-display text-[5rem] font-extrabold leading-none text-white/[0.05]">{course.category.shortName}</span>
          <span className="relative inline-flex items-center gap-2 rounded-full bg-white/10 py-1 pl-1 pr-3 text-[13px] font-semibold text-white ring-1 ring-inset ring-white/15 backdrop-blur">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gold-300 text-night">
              <ExamIcon slug={course.category.slug} className="h-3.5 w-3.5" />
            </span>
            {course.category.shortName}
          </span>
        </div>
      )}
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
        <span aria-hidden className={buttonClasses({ variant: "secondary", size: "lg", className: "mt-auto w-full group-hover:bg-gold-400 group-hover:text-night" })}>
          View course details <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </span>
      </div>
    </article>
  );
}
