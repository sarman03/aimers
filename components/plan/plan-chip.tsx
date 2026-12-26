import { PLAN_LABELS, type PlanKind } from "@/lib/plan/labels";
import { cn } from "@/lib/utils";

const TONE: Record<PlanKind, string> = {
  classes: "bg-navy-50 text-navy-800", pyq: "bg-gold-50 text-gold-700 ring-1 ring-inset ring-gold-300", test: "bg-navy-900 text-white", revision: "bg-emerald-50 text-emerald-800",
};

export function PlanChip({ kind, className }: { kind: PlanKind; className?: string }) {
  return <span className={cn("inline-flex shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold", TONE[kind], className)}>{PLAN_LABELS[kind]}</span>;
}
