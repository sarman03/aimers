import { formatDate, formatINR } from "@/lib/format";
import type { PlanStage, PlanView } from "@/lib/payments/instalments";
import { cn } from "@/lib/utils";

const rupees = (paise: number) => formatINR(paise / 100);

const STAGES: Record<PlanStage, { label: string; style: string }> = {
  paid: { label: "Fully paid", style: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  on_track: { label: "On track", style: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  soon: { label: "Due soon", style: "bg-gold-50 text-gold-700 ring-gold-300" },
  late: { label: "Late", style: "bg-red-50 text-red-800 ring-red-200" },
  paused: { label: "Late, access paused", style: "bg-red-50 text-red-800 ring-red-200" },
};

export function PlanStagePill({ p }: { p: Pick<PlanView, "stage" | "status"> }) {
  const s = p.status === "refunded" ? { label: "Refunded", style: "bg-slate-100 text-slate-700 ring-slate-200" }
    : p.status === "closed" ? { label: "Closed, nothing more due", style: "bg-slate-100 text-slate-700 ring-slate-200" }
    : STAGES[p.stage];
  return <span className={cn("inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ring-inset", s.style)}>{s.label}</span>;
}

/** What is paid, what is left and when, for the student and the admin. */
export function PlanSchedule({ p, headingLevel = 2 }: { p: PlanView; headingLevel?: 2 | 3 }) {
  const Heading = `h${headingLevel}` as "h2" | "h3";
  const open = p.status === "active" && p.balance > 0;
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Heading className="text-base font-bold text-navy-900">{p.courses} <span className="font-normal text-slate-600">· {p.batches}</span></Heading>
        <PlanStagePill p={p} />
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-3">
        {([["Total fee", p.total], ["Paid", p.paid], ["Still to pay", open ? p.balance : 0]] as const).map(([k, v]) => (
          <div key={k}><dt className="text-sm text-slate-600">{k}</dt><dd className="font-display text-lg font-bold tabular-nums text-navy-900 sm:text-xl">{rupees(v)}</dd></div>
        ))}
      </dl>
      {open && (
        <ul className="mt-4 divide-y divide-navy-50 border-t border-navy-100 text-sm">
          {p.parts.filter((x) => x.left > 0).map((x) => {
            const isNext = x.dueOn === p.next?.dueOn;
            const late = isNext && (p.stage === "late" || p.stage === "paused");
            return (
              <li key={x.dueOn} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5">
                <span className={late ? "font-semibold text-red-800" : "text-navy-900"}>{late ? "Was due" : "Due"} {formatDate(x.dueOn)}</span>
                <span className="font-semibold tabular-nums text-navy-900">{rupees(x.left)}{x.left < x.amount && <span className="font-normal text-slate-600"> left of {rupees(x.amount)}</span>}</span>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
