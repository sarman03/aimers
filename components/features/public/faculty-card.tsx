import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import type { FacultySummary } from "@/lib/content/types";

/** `card`: centred profile tile for grids. `row`: compact horizontal row for course pages. */
export function FacultyCard({ faculty, variant = "card" }: { faculty: FacultySummary; variant?: "card" | "row" }) {
  if (variant === "row") {
    return (
      <Link
        href={`/faculty/${faculty.slug}`}
        className="group flex items-center gap-4 rounded-2xl border border-navy-100 bg-white p-4 transition duration-200 hover:border-gold-300 hover:shadow-lg hover:shadow-navy-900/5"
      >
        <Avatar name={faculty.name} photo={faculty.photo} size={64} className="ring-4 ring-gold-100" />
        <span className="min-w-0 flex-1">
          <span className="block font-display text-base font-bold text-navy-900">{faculty.name}</span>
          {faculty.title && <span className="block text-sm font-medium text-gold-700">{faculty.title}</span>}
          {faculty.subjectsAtAimers.length > 0 && (
            <span className="mt-0.5 block truncate text-xs text-slate-600">Teaches: {faculty.subjectsAtAimers.join(", ")}</span>
          )}
        </span>
        <ArrowRight aria-hidden className="h-4 w-4 shrink-0 text-gold-700 transition-transform group-hover:translate-x-1" />
      </Link>
    );
  }
  return (
    <Link
      href={`/faculty/${faculty.slug}`}
      className="group flex h-full flex-col items-center rounded-2xl border border-navy-100 bg-white p-6 text-center shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-gold-300 hover:shadow-xl hover:shadow-navy-900/10"
    >
      <Avatar name={faculty.name} photo={faculty.photo} size={96} className="ring-4 ring-gold-100 transition group-hover:ring-gold-300" />
      <h3 className="mt-4 text-lg font-bold">{faculty.name}</h3>
      {faculty.title && <p className="text-sm font-medium text-gold-700">{faculty.title}</p>}
      {faculty.qualifications && <p className="mt-1 text-sm text-slate-600">{faculty.qualifications}</p>}
      {faculty.subjectsAtAimers.length > 0 && (
        <p className="mt-2 text-xs text-slate-600">Teaches: {faculty.subjectsAtAimers.join(", ")}</p>
      )}
    </Link>
  );
}
