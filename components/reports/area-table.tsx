import type { AreaRow } from "@/lib/reports/student";

/** Right, wrong, skipped and accuracy by subject or chapter. Accuracy = right ÷ answered. */
export function AreaTable({ caption, rows, showSubject = false }: { caption: string; rows: AreaRow[]; showSubject?: boolean }) {
  if (rows.length === 0) return <p className="text-sm text-slate-600">No results yet.</p>;
  return (
    <div className="relative overflow-x-auto rounded-2xl border border-navy-100 bg-white">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-navy-50 text-xs uppercase tracking-wider text-slate-700">
          <tr>
            <th scope="col" className="px-4 py-3 font-semibold">{caption}</th>
            <th scope="col" className="px-3 py-3 font-semibold">Accuracy</th>
            <th scope="col" className="px-3 py-3 font-semibold">Right</th>
            <th scope="col" className="px-3 py-3 font-semibold">Wrong</th>
            <th scope="col" className="px-3 py-3 font-semibold">Skipped</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-navy-100">
          {rows.map((r) => (
            <tr key={r.id}>
              <th scope="row" className="px-4 py-3 font-semibold text-navy-900">
                {r.name}
                {showSubject && r.subject && <span className="block text-xs font-normal text-slate-600">{r.subject}</span>}
              </th>
              <td className="whitespace-nowrap px-3 py-3 tabular-nums">
                {r.accuracy === null ? "—" : `${r.accuracy}%`}
                <span className="mt-1 block h-1.5 w-20 overflow-hidden rounded-full bg-navy-100" aria-hidden>
                  <span className="block h-full rounded-full bg-[#3a62a8]" style={{ width: `${r.accuracy ?? 0}%` }} />
                </span>
              </td>
              <td className="px-3 py-3 tabular-nums">{r.correct}</td>
              <td className="px-3 py-3 tabular-nums">{r.incorrect}</td>
              <td className="px-3 py-3 tabular-nums">{r.unanswered}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function StatTiles({ items }: { items: [string, string][] }) {
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {items.map(([k, v]) => (
        <div key={k} className="rounded-2xl border border-navy-100 bg-white p-4">
          <dt className="text-xs font-semibold uppercase tracking-wider text-slate-600">{k}</dt>
          <dd className="mt-1 text-2xl font-extrabold tabular-nums text-navy-900">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export const pct = (v: number | null) => (v === null ? "—" : `${v}%`);
