import { Sparkle } from "lucide-react";
import { Marquee } from "@/components/public-ui/marquee";
import type { ExamCategorySummary } from "@/lib/content/types";

/** The exams Aimers teaches and what every course includes, scrolling sideways under the hero. */
export function ExamStrip({ categories, highlights }: { categories: ExamCategorySummary[]; highlights: string[] }) {
  const words = [...categories.map((c) => c.name), ...highlights];
  if (words.length === 0) return null;
  return (
    <section aria-label="What we cover" data-surface="dark" className="border-y border-white/[0.06] bg-night py-5 text-white">
      <Marquee
        duration={Math.max(30, words.length * 6)}
        items={words.map((w) => (
          <span key={w} className="inline-flex items-center gap-3 whitespace-nowrap font-display text-lg font-semibold text-navy-100/90 sm:text-xl">
            <Sparkle aria-hidden className="h-4 w-4 fill-gold-300 text-gold-300" />
            {w}
          </span>
        ))}
      />
    </section>
  );
}
