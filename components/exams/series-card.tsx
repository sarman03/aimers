import Link from "next/link";
import { StatusPill } from "@/components/admin/table";
import type { TestSeriesRow } from "@/lib/admin/catalog/test-series";

/** One test series for staff, with links to what they can change. */
export function SeriesCard({ s, links }: { s: TestSeriesRow; links: { label: string; href: string }[] }) {
  const facts: [string, number][] = [["Published tests", s.published], ["Drafts", s.drafts], ["Students", s.students]];
  return (
    <li className="flex flex-col rounded-2xl border border-navy-100 bg-white p-5">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-lg font-bold text-navy-900 [overflow-wrap:anywhere]">{s.title}</h2>
        <StatusPill on={s.isPublished} />
      </div>
      <p className="mt-1 text-sm text-slate-600">{s.includedIn.length ? `Included in ${s.includedIn.map((c) => c.title).join(" and ")}` : "Not included in any course"}</p>
      <dl className="mt-4 grid grid-cols-3 gap-3">
        {facts.map(([label, n]) => (
          <div key={label}>
            <dt className="text-xs text-slate-600">{label}</dt>
            <dd className="text-lg font-bold tabular-nums text-navy-900">{n}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-auto flex flex-wrap gap-x-5 pt-3">
        {links.map((l) => (
          <Link key={l.label} href={l.href} className="inline-flex min-h-11 items-center text-sm font-semibold text-gold-700 underline-offset-4 hover:underline">{l.label}<span className="sr-only">: {s.title}</span></Link>
        ))}
      </div>
    </li>
  );
}
