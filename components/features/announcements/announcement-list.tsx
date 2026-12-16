import Link from "next/link";
import { Pin } from "lucide-react";
import { formatDate } from "@/lib/format";
import type { DashboardAnnouncement } from "@/lib/dashboard/announcements";

export function AnnouncementList({ items, headingLevel = 2 }: { items: DashboardAnnouncement[]; headingLevel?: 2 | 3 }) {
  const H = headingLevel === 2 ? "h2" : "h3";
  return (
    <ul className="grid gap-3">
      {items.map((a) => (
        <li key={a.id} className="rounded-2xl border border-navy-100 bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <H className="text-base font-bold text-navy-900">
              {a.pinned && <Pin aria-label="Pinned" className="mr-1.5 inline h-4 w-4 text-gold-700" />}
              {a.title}
            </H>
            <span className="text-xs text-slate-600">{formatDate(a.publishAt)}</span>
          </div>
          {a.body && <p className="mt-2 whitespace-pre-line text-sm text-slate-700">{a.body}</p>}
          {a.linkUrl && (
            <Link href={a.linkUrl} className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-navy-800 underline underline-offset-4 hover:text-gold-700">
              {a.linkLabel || "Open"}
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}
