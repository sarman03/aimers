import Link from "next/link";
import { ArrowRight, Clock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { discountPercent, formatINR, formatValidity } from "@/lib/format";
import type { CourseSummary } from "@/lib/content/types";

export function CourseCard({ course }: { course: CourseSummary }) {
  const discount = discountPercent(course.price, course.mrp);
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg">
      <div className="relative flex h-36 items-end bg-gradient-to-br from-navy-900 to-navy-700 p-4">
        <div aria-hidden className="absolute right-4 top-4 h-16 w-16 rounded-full border-4 border-gold-500/30" />
        <Badge tone="gold">{course.category.shortName}</Badge>
      </div>
      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-lg font-bold leading-snug">
          <Link href={`/courses/${course.slug}`} className="after:absolute after:inset-0 focus:outline-none">
            <span className="relative">{course.title}</span>
          </Link>
        </h3>
        <p className="mt-2 line-clamp-2 text-sm text-slate-600">{course.description}</p>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
          <span>{formatValidity(course.validityDays)}</span>
          {course.durationText && (
            <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{course.durationText}</span>
          )}
        </div>
        <div className="mt-auto flex items-end justify-between pt-5">
          <div>
            {course.isFree ? (
              <span className="text-xl font-extrabold text-emerald-700">Free</span>
            ) : (
              <div className="flex items-baseline gap-2">
                <span className="text-xl font-extrabold text-navy-900">{formatINR(course.price)}</span>
                {discount !== null && course.mrp !== null && (
                  <>
                    <span className="text-sm text-slate-400 line-through">{formatINR(course.mrp)}</span>
                    <span className="text-xs font-bold text-emerald-700">{discount}% off</span>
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
