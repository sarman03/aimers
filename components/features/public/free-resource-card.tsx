import { ClipboardCheck, FileText, Newspaper, Play } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { FreeResourceItem, FreeResourceType } from "@/lib/content/types";

export const FREE_RESOURCE_LABELS: Record<FreeResourceType, string> = {
  demo_lecture: "Demo lecture",
  sample_test: "Sample test",
  notes: "Free notes",
  article: "Article",
};

const ICONS = { demo_lecture: Play, sample_test: ClipboardCheck, notes: FileText, article: Newspaper } as const;

export function FreeResourceCard({ r }: { r: FreeResourceItem }) {
  const Icon = ICONS[r.type];
  return (
    <a
      href={r.url}
      target="_blank"
      rel="noopener noreferrer"
      className="flex gap-4 rounded-2xl border border-navy-100 bg-white p-5 shadow-sm transition hover:border-gold-300 hover:shadow-md"
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gold-50 text-gold-700">
        <Icon className="h-5 w-5" />
      </span>
      <div>
        <Badge tone="green">Free · {FREE_RESOURCE_LABELS[r.type]}</Badge>
        <h3 className="mt-2 font-semibold text-navy-900">{r.title}</h3>
        {r.description && <p className="mt-1 text-sm text-slate-600">{r.description}</p>}
      </div>
    </a>
  );
}
