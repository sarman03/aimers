import type { Bucket } from "@/lib/reports/stats";
import { formatDate } from "@/lib/format";

/*
 * Small server-rendered SVG charts. One series each, so no legend; every mark has a native tooltip on a hit area larger
 * than the mark, and every chart has a table alternative. The mark colour (#3a62a8) passed the palette validator on white.
 * Charts keep a 560px drawing width (text stays readable) and scroll sideways on narrow screens.
 */

const MARK = "#3a62a8";
const W = 560;
const H = 220;
const PAD = { top: 18, right: 16, bottom: 30, left: 36 };
const plotW = W - PAD.left - PAD.right;
const plotH = H - PAD.top - PAD.bottom;
const y = (p: number) => PAD.top + plotH - (Math.max(0, Math.min(100, p)) / 100) * plotH;

function Grid() {
  return (
    <g aria-hidden>
      {[0, 25, 50, 75, 100].map((v) => (
        <g key={v}>
          <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} stroke="#e2e8f0" strokeWidth={1} />
          <text x={PAD.left - 6} y={y(v) + 4} textAnchor="end" fontSize={11} fill="#475569">{v}%</text>
        </g>
      ))}
    </g>
  );
}

function Frame({ label, children, table }: { label: string; children: React.ReactNode; table: React.ReactNode }) {
  return (
    <figure className="rounded-2xl border border-navy-100 bg-white p-4">
      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="h-auto w-full min-w-[35rem] max-w-3xl">
          {children}
        </svg>
      </div>
      <details className="mt-2 text-sm">
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-navy-800">Show as a table</summary>
        <div className="relative overflow-x-auto">{table}</div>
      </details>
    </figure>
  );
}

export type TimelinePoint = { id: string; title: string; at: string; percent: number };

/** Score % per attempt, oldest to newest. */
export function ScoreTimeline({ points }: { points: TimelinePoint[] }) {
  const step = points.length > 1 ? plotW / (points.length - 1) : 0;
  const x = (i: number) => (points.length > 1 ? PAD.left + i * step : PAD.left + plotW / 2);
  const last = points.at(-1);
  const label = `Score over time: ${points.length} attempts, from ${points[0]?.percent ?? 0}% to ${last?.percent ?? 0}%.`;
  return (
    <Frame
      label={label}
      table={
        <table className="mt-2 w-full text-left text-sm">
          <thead className="text-xs uppercase tracking-wider text-slate-600"><tr><th scope="col" className="py-2 pr-3">Test</th><th scope="col" className="py-2 pr-3">Date</th><th scope="col" className="py-2">Score</th></tr></thead>
          <tbody className="divide-y divide-navy-100">
            {points.map((p) => <tr key={p.id}><td className="py-2 pr-3">{p.title}</td><td className="py-2 pr-3 whitespace-nowrap">{formatDate(p.at)}</td><td className="py-2 tabular-nums">{p.percent}%</td></tr>)}
          </tbody>
        </table>
      }
    >
      <Grid />
      {points.length > 1 && (
        <polyline points={points.map((p, i) => `${x(i)},${y(p.percent)}`).join(" ")} fill="none" stroke={MARK} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      )}
      {points.map((p, i) => (
        <g key={p.id}>
          <title>{`${p.title} · ${formatDate(p.at)} · ${p.percent}%`}</title>
          <circle cx={x(i)} cy={y(p.percent)} r={14} fill="transparent" />
          <circle cx={x(i)} cy={y(p.percent)} r={4.5} fill={MARK} stroke="#ffffff" strokeWidth={2} />
        </g>
      ))}
      {last && (
        <text x={Math.min(x(points.length - 1), W - PAD.right)} y={y(last.percent) - 10} textAnchor={points.length > 1 ? "end" : "middle"} fontSize={12} fontWeight={700} fill="#0b1f3a">
          {last.percent}%
        </text>
      )}
      {points.length > 0 && (
        <g aria-hidden fontSize={11} fill="#475569">
          <text x={x(0)} y={H - 8} textAnchor={points.length > 1 ? "start" : "middle"}>{formatDate(points[0].at)}</text>
          {points.length > 1 && <text x={x(points.length - 1)} y={H - 8} textAnchor="end">{formatDate(last!.at)}</text>}
        </g>
      )}
    </Frame>
  );
}

/** How many students scored in each 10-point band. */
export function DistributionChart({ buckets, caption }: { buckets: Bucket[]; caption: string }) {
  const max = Math.max(1, ...buckets.map((b) => b.count));
  const slot = plotW / buckets.length;
  const barW = slot - 2; // 2px surface gap between bars
  const barY = (n: number) => PAD.top + plotH - (n / max) * plotH;
  const total = buckets.reduce((n, b) => n + b.count, 0);
  return (
    <Frame
      label={`${caption}: ${total} students across ten score bands.`}
      table={
        <table className="mt-2 w-full text-left text-sm">
          <thead className="text-xs uppercase tracking-wider text-slate-600"><tr><th scope="col" className="py-2 pr-3">Score band</th><th scope="col" className="py-2">Students</th></tr></thead>
          <tbody className="divide-y divide-navy-100">{buckets.map((b) => <tr key={b.label}><td className="py-2 pr-3">{b.label}%</td><td className="py-2 tabular-nums">{b.count}</td></tr>)}</tbody>
        </table>
      }
    >
      <line x1={PAD.left} x2={W - PAD.right} y1={PAD.top + plotH} y2={PAD.top + plotH} stroke="#cbd5e1" strokeWidth={1} aria-hidden />
      {buckets.map((b, i) => {
        const x0 = PAD.left + i * slot + 1;
        const top = barY(b.count);
        const h = PAD.top + plotH - top;
        const r = Math.min(4, h, barW / 2);
        return (
          <g key={b.label}>
            <title>{`${b.label}%: ${b.count} student${b.count === 1 ? "" : "s"}`}</title>
            <rect x={x0} y={PAD.top} width={barW} height={plotH} fill="transparent" />
            {b.count > 0 && (
              <>
                {/* Rounded at the data end only; square at the baseline. */}
                <path d={`M${x0},${PAD.top + plotH} V${top + r} Q${x0},${top} ${x0 + r},${top} H${x0 + barW - r} Q${x0 + barW},${top} ${x0 + barW},${top + r} V${PAD.top + plotH} Z`} fill={MARK} />
                <text x={x0 + barW / 2} y={top - 5} textAnchor="middle" fontSize={11} fontWeight={700} fill="#0b1f3a">{b.count}</text>
              </>
            )}
            <text x={x0 + barW / 2} y={H - 10} textAnchor="middle" fontSize={10} fill="#475569" aria-hidden>{b.label}</text>
          </g>
        );
      })}
    </Frame>
  );
}
