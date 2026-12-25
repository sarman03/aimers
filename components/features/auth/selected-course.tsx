"use client";

import { useSearchParams } from "next/navigation";
import { JoinSteps } from "@/components/features/enrol/join-steps";
import { courseSlugFromNext } from "@/lib/auth/enrol-path";
import type { EnrolChoice } from "@/lib/content/test-series";

type Props = { choices: EnrolChoice[] };

/** The course or test series a visitor pressed Enrol on, read from ?next=/student/enrol/<slug>. Render inside <Suspense>. */
function useSelected(choices: EnrolChoice[]) {
  const slug = courseSlugFromNext(useSearchParams().get("next"));
  return choices.find((c) => c.slug === slug);
}

/** On Login and Register: names what they chose. */
export function SelectedCourse({ choices }: Props) {
  const chosen = useSelected(choices);
  if (!chosen) return null;
  return (
    <p className="mb-6 rounded-xl bg-gold-50 px-4 py-3 text-[15px] text-navy-900 ring-1 ring-inset ring-gold-300/60">
      Selected {chosen.isSeries ? "test series" : "course"}: <strong className="font-semibold">{chosen.title}</strong>
    </p>
  );
}

/** The steps to join, worded for what they chose. */
export function SelectedJoinSteps({ choices, className }: Props & { className?: string }) {
  return <JoinSteps series={useSelected(choices)?.isSeries} className={className} />;
}
