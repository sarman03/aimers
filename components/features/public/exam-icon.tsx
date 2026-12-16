import { GraduationCap, Landmark, Sprout, Stethoscope, Wheat, type LucideIcon } from "lucide-react";

/** One recognisable icon per examination; unknown categories fall back to a graduation cap. */
const EXAM_ICONS: Record<string, LucideIcon> = {
  "pau-cet": Sprout,
  ppmet: Stethoscope,
  "university-entrance": Landmark,
  "agriculture-exams": Wheat,
};

export function ExamIcon({ slug, className }: { slug: string; className?: string }) {
  const Icon = EXAM_ICONS[slug] ?? GraduationCap;
  return <Icon aria-hidden className={className} />;
}
