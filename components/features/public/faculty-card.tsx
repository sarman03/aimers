import Link from "next/link";
import { Avatar } from "@/components/ui/avatar";
import type { FacultySummary } from "@/lib/content/types";

export function FacultyCard({ faculty }: { faculty: FacultySummary }) {
  return (
    <Link
      href={`/faculty/${faculty.slug}`}
      className="flex flex-col items-center rounded-2xl border border-navy-100 bg-white p-6 text-center shadow-sm transition hover:border-gold-300 hover:shadow-lg"
    >
      <Avatar name={faculty.name} photo={faculty.photo} size={96} className="ring-4 ring-gold-100" />
      <h3 className="mt-4 text-lg font-bold">{faculty.name}</h3>
      {faculty.title && <p className="text-sm font-medium text-gold-700">{faculty.title}</p>}
      {faculty.qualifications && <p className="mt-1 text-sm text-slate-600">{faculty.qualifications}</p>}
      {faculty.subjectsAtAimers.length > 0 && (
        <p className="mt-2 text-xs text-slate-500">Teaches: {faculty.subjectsAtAimers.join(", ")}</p>
      )}
    </Link>
  );
}
