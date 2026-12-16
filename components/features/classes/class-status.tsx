import type { DisplayStatus } from "@/lib/classes/status";
import { cn } from "@/lib/utils";

const STYLES: Record<DisplayStatus, string> = {
  scheduled: "bg-navy-50 text-navy-800",
  rescheduled: "bg-gold-50 text-gold-700",
  live: "bg-emerald-50 text-emerald-800",
  completed: "bg-slate-100 text-slate-700",
  cancelled: "bg-red-50 text-red-800",
};
const LABELS: Record<DisplayStatus, string> = { scheduled: "Scheduled", rescheduled: "Rescheduled", live: "Live now", completed: "Completed", cancelled: "Cancelled" };

export function ClassStatus({ status }: { status: DisplayStatus }) {
  return <span className={cn("inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold", STYLES[status])}>{LABELS[status]}</span>;
}
