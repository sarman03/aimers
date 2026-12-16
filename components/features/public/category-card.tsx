import Link from "next/link";
import { ArrowRight, GraduationCap } from "lucide-react";
import type { ExamCategorySummary } from "@/lib/content/types";

export function CategoryCard({ category }: { category: ExamCategorySummary }) {
  return (
    <Link
      href={`/exams/${category.slug}`}
      className="group flex flex-col rounded-2xl border border-navy-100 bg-white p-6 shadow-sm transition hover:border-gold-300 hover:shadow-lg"
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-navy-900 text-gold-300">
        <GraduationCap className="h-6 w-6" />
      </span>
      <h3 className="mt-4 text-lg font-bold">{category.name}</h3>
      <p className="mt-2 flex-1 text-sm text-slate-600">{category.description}</p>
      <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-gold-700 transition-all group-hover:gap-2">
        Explore courses <ArrowRight className="h-4 w-4" />
      </span>
    </Link>
  );
}
