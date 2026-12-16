import type { EnrolmentState } from "@/lib/payments/student";
import { cn } from "@/lib/utils";

const STYLES: Record<EnrolmentState, string> = {
  active: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  expiring: "bg-gold-50 text-gold-700 ring-gold-300",
  expired: "bg-slate-100 text-slate-700 ring-slate-200",
  suspended: "bg-red-50 text-red-800 ring-red-200",
  refunded: "bg-slate-100 text-slate-700 ring-slate-200",
};

export function enrolmentStateLabel(state: EnrolmentState, daysLeft: number): string {
  if (state === "expiring") return daysLeft <= 1 ? "Expires today" : `Expires in ${daysLeft} days`;
  return { active: "Active", expired: "Expired", suspended: "Suspended", refunded: "Refunded" }[state];
}

export function EnrolmentStatus({ state, daysLeft }: { state: EnrolmentState; daysLeft: number }) {
  return (
    <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ring-inset", STYLES[state])}>
      {enrolmentStateLabel(state, daysLeft)}
    </span>
  );
}
