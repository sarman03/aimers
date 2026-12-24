import { ArrowUpRight, ClipboardCheck, FileText, Newspaper, Play } from "lucide-react";
import type { FreeResourceItem, FreeResourceType } from "@/lib/content/types";

export const FREE_RESOURCE_LABELS: Record<FreeResourceType, string> = {
  video: "Free video",
  demo_lecture: "Demo lecture",
  sample_test: "Sample test",
  notes: "Free notes",
  article: "Article",
};

const ICONS = { video: Play, demo_lecture: Play, sample_test: ClipboardCheck, notes: FileText, article: Newspaper } as const;

/** A free resource that opens in a new tab: type icon, type label, title and a short description. */
export function FreeResourceCard({ r }: { r: FreeResourceItem }) {
  const Icon = ICONS[r.type];
  return (
    <a
      href={r.url}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex h-full gap-4 rounded-[20px] border border-navy-100 bg-white p-5 transition duration-300 hover:-translate-y-0.5 hover:border-gold-300 hover:shadow-[0_20px_40px_-24px_rgb(11_31_58/0.35)] sm:p-6"
    >
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-gold-200 transition group-hover:bg-gold-400 group-hover:text-night">
        <Icon aria-hidden className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between gap-3">
          <span className="text-[13px] font-semibold text-emerald-700">Free {FREE_RESOURCE_LABELS[r.type].replace(/^Free /, "").toLowerCase()}</span>
          <ArrowUpRight aria-hidden className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-navy-900" />
        </span>
        <span className="mt-1.5 block font-display text-lg font-bold leading-snug text-navy-900">{r.title}</span>
        {r.description && <span className="mt-1 block text-[15px] leading-relaxed text-slate-600">{r.description}</span>}
        <span className="sr-only"> (opens in a new tab)</span>
      </span>
    </a>
  );
}
