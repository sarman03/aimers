import { Quote } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import type { TestimonialItem } from "@/lib/content/types";

export function TestimonialCard({ t }: { t: TestimonialItem }) {
  return (
    <figure className="flex h-full flex-col rounded-2xl border border-navy-100 bg-white p-6 shadow-sm">
      <Quote className="h-6 w-6 text-gold-500" aria-hidden />
      <blockquote className="mt-3 flex-1 text-sm leading-relaxed text-slate-700">“{t.quote}”</blockquote>
      <figcaption className="mt-5 flex items-center gap-3">
        <Avatar name={t.studentName} photo={t.photo} size={44} />
        <div>
          <p className="font-semibold text-navy-900">{t.studentName}</p>
          <p className="text-xs text-slate-500">
            {t.exam} {t.year}{t.achievement ? ` · ${t.achievement}` : ""}
          </p>
        </div>
      </figcaption>
    </figure>
  );
}
