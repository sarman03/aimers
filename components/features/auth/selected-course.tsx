"use client";

import { useSearchParams } from "next/navigation";
import { courseSlugFromNext } from "@/lib/auth/enrol-path";

/** On Login and Register: the course a visitor pressed Enrol on, read from ?next=/student/enrol/<slug>. Render inside <Suspense>. */
export function SelectedCourse({ courses }: { courses: { slug: string; title: string }[] }) {
  const slug = courseSlugFromNext(useSearchParams().get("next"));
  const course = courses.find((c) => c.slug === slug);
  if (!course) return null;
  return (
    <p className="mb-6 rounded-xl bg-gold-50 px-4 py-3 text-[15px] text-navy-900 ring-1 ring-inset ring-gold-300/60">
      Selected course: <strong className="font-semibold">{course.title}</strong>
    </p>
  );
}
