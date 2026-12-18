import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import type { FacultySummary } from "@/lib/content/types";
import { cn } from "@/lib/utils";

/** `card`: profile tile for grids, with the full description when `showBio` is set. `row`: compact horizontal row for course pages. */
export function FacultyCard({ faculty, variant = "card", showBio = false }: { faculty: FacultySummary; variant?: "card" | "row"; showBio?: boolean }) {
  if (variant === "row") {
    return (
      <Link
        href={`/faculty/${faculty.slug}`}
        className="group flex items-center gap-4 rounded-[20px] border border-navy-100 bg-white p-4 transition duration-300 hover:-translate-y-0.5 hover:border-gold-300 hover:shadow-[0_20px_40px_-24px_rgb(11_31_58/0.35)]"
      >
        <Avatar name={faculty.name} photo={faculty.photo} size={64} className="ring-4 ring-gold-100" />
        <span className="min-w-0 flex-1">
          <span className="block font-display text-lg font-bold text-navy-900">{faculty.name}</span>
          {faculty.title && <span className="block text-sm font-medium text-gold-700">{faculty.title}</span>}
          {faculty.subjectsAtAimers.length > 0 && (
            <span className="mt-0.5 block truncate text-[13px] text-slate-600">Teaches: {faculty.subjectsAtAimers.join(", ")}</span>
          )}
        </span>
        <ArrowRight aria-hidden className="h-4 w-4 shrink-0 text-navy-700 transition-transform group-hover:translate-x-1" />
      </Link>
    );
  }
  return (
    <Link
      href={`/faculty/${faculty.slug}`}
      className="group relative flex h-full flex-col overflow-hidden rounded-[20px] border border-navy-100 bg-white transition duration-300 hover:-translate-y-1 hover:border-gold-300 hover:shadow-[0_28px_56px_-28px_rgb(11_31_58/0.4)]"
    >
      {faculty.photo ? (
        <span className="relative block aspect-square overflow-hidden bg-night">
          <Image
            src={faculty.photo}
            alt={faculty.name}
            fill
            sizes="(min-width: 1024px) 25rem, (min-width: 640px) 50vw, 100vw"
            className="object-cover object-top transition duration-500 group-hover:scale-[1.03]"
          />
        </span>
      ) : (
        <span aria-hidden className="night relative flex h-20 justify-end p-4">
          <ArrowUpRight className="h-5 w-5 text-white/40 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-gold-200" />
        </span>
      )}
      <span className={cn("relative flex flex-1 flex-col px-6 pb-6", faculty.photo ? "pt-1" : "-mt-12")}>
        {!faculty.photo && <Avatar name={faculty.name} size={88} className="ring-4 ring-white" />}
        <h3 className="mt-4 font-display text-xl font-bold leading-snug text-navy-900">{faculty.name}</h3>
        {faculty.title && <p className="mt-0.5 text-sm font-medium text-gold-700">{faculty.title}</p>}
        {faculty.qualifications && <p className="mt-2 text-sm leading-relaxed text-slate-600">{faculty.qualifications}</p>}
        {showBio && faculty.bio && <p className="mt-3 whitespace-pre-line text-[15px] leading-relaxed text-slate-600">{faculty.bio}</p>}
        {faculty.subjectsAtAimers.length > 0 && (
          <ul className="mt-auto flex flex-wrap gap-1.5 pt-4">
            {faculty.subjectsAtAimers.map((s) => (
              <li key={s} className="rounded-full bg-mist px-2.5 py-1 text-xs font-medium text-navy-700">{s}</li>
            ))}
          </ul>
        )}
      </span>
    </Link>
  );
}
