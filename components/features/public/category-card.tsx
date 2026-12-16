import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ExamIcon } from "@/components/features/public/exam-icon";
import type { ExamCategorySummary } from "@/lib/content/types";

export function CategoryCard({ category }: { category: ExamCategorySummary }) {
  return (
    <Link
      href={`/exams/${category.slug}`}
      className="group flex h-full gap-4 rounded-2xl border border-navy-100 bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-gold-300 hover:shadow-xl hover:shadow-navy-900/10 sm:flex-col sm:p-6"
    >
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-gold-300 transition duration-300 group-hover:bg-gold-500 group-hover:text-navy-950">
        <ExamIcon slug={category.slug} className="h-6 w-6" />
      </span>
      <span className="flex flex-1 flex-col">
        <h3 className="text-lg font-bold leading-snug sm:mt-1">{category.name}</h3>
        <span className="mt-1.5 line-clamp-3 flex-1 text-sm text-slate-600">{category.description}</span>
        <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-gold-700 transition-all group-hover:gap-2">
          Explore courses <ArrowRight className="h-4 w-4" />
        </span>
      </span>
    </Link>
  );
}
