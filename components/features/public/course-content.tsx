import { Plus } from "lucide-react";
import { SyllabusTopics } from "@/components/features/public/syllabus-topics";
import type { SyllabusSection } from "@/lib/content/types";

/** What a course covers. Its test series page shows the same lists. */
export function SubjectList({ subjects }: { subjects: string[] }) {
  return (
    <ul className="mt-5 flex flex-wrap gap-2">
      {subjects.map((s) => (
        <li key={s} className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-navy-900 ring-1 ring-inset ring-navy-100">{s}</li>
      ))}
    </ul>
  );
}

export function SyllabusList({ syllabus }: { syllabus: SyllabusSection[] }) {
  return (
    <div className="mt-6 divide-y divide-navy-100 rounded-[20px] bg-white px-5 ring-1 ring-inset ring-navy-100 sm:px-7">
      {syllabus.map((s) => (
        <details key={s.title} className="group py-1">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 font-display text-lg font-semibold text-navy-900 [&::-webkit-details-marker]:hidden">
            {s.title}
            <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-mist text-navy-700 transition-transform duration-300 group-open:rotate-45">
              <Plus className="h-4 w-4" />
            </span>
          </summary>
          <SyllabusTopics items={s.items} />
        </details>
      ))}
    </div>
  );
}
