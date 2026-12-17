import Link from "next/link";
import type { StaffOverview } from "@/lib/reports/overview";
import { formatDateTime } from "@/lib/format";
import { pct } from "./area-table";
import { SectionHead } from "@/components/dashboard/section-head";

/** Open and upcoming tests, and the latest results, for a staff home page. */
export function StaffOverviewSections({ o, testsBase }: { o: StaffOverview; testsBase: string }) {
  return (
    <div className="mt-10 grid gap-8 lg:grid-cols-2">
      <section aria-labelledby="open-tests">
        <SectionHead id="open-tests" title="Open and upcoming tests" href={testsBase} linkLabel="All tests" />
        {o.upcoming.length === 0 ? (
          <p className="rounded-[20px] border border-dashed border-navy-200 bg-white p-6 text-[15px] text-slate-600">No tests are open or scheduled.{o.drafts > 0 && ` ${o.drafts === 1 ? "1 draft is" : `${o.drafts} drafts are`} waiting to be published.`}</p>
        ) : (
          <ul className="grid gap-2">
            {o.upcoming.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-navy-100 bg-white px-4 py-3.5">
                <Link href={`${testsBase}/${t.id}`} className="font-semibold text-navy-900 underline-offset-4 hover:underline [overflow-wrap:anywhere]">{t.title}</Link>
                <span className="text-xs font-semibold text-slate-600">
                  {t.open ? (t.windowEnd ? `Open until ${formatDateTime(t.windowEnd)}` : "Open now") : t.windowStart ? `Opens ${formatDateTime(t.windowStart)}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="recent-results">
        <SectionHead id="recent-results" title="Latest results" />
        {o.recent.length === 0 ? (
          <p className="rounded-[20px] border border-dashed border-navy-200 bg-white p-6 text-[15px] text-slate-600">Results appear here once students take a published test.</p>
        ) : (
          <ul className="grid gap-2">
            {o.recent.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-navy-100 bg-white px-4 py-3.5">
                <Link href={`${testsBase}/${t.id}/results`} className="font-semibold text-navy-900 underline-offset-4 hover:underline [overflow-wrap:anywhere]">{t.title}</Link>
                <span className="text-sm tabular-nums text-slate-700">{t.attempted === 1 ? "1 student" : `${t.attempted} students`} · average {pct(t.averagePercent)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
