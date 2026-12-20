import type { DisplayStatus } from "@/lib/classes/status";
import type { StudentClassMark } from "@/lib/classes/attendance";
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

const MARK_STYLES: Record<StudentClassMark, string> = {
  present: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  late: "bg-gold-50 text-gold-700 ring-gold-200",
  absent: "bg-red-50 text-red-800 ring-red-200",
  joined: "bg-navy-50 text-navy-800 ring-navy-200",
};
export const MARK_LABELS: Record<StudentClassMark, string> = { present: "Attended", late: "Attended late", absent: "Missed", joined: "You joined" };

/** A student's own attendance at a class. "You joined" means a Join click with no attendance saved yet. */
export function AttendanceMarkChip({ mark }: { mark: StudentClassMark }) {
  return <span className={cn("inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ring-inset", MARK_STYLES[mark])}>{MARK_LABELS[mark]}</span>;
}

/** A teacher's class request: waiting for the admin, or declined. Approved classes show nothing extra. */
export function ApprovalChip({ approval }: { approval: "pending" | "approved" | "declined" }) {
  if (approval === "approved") return null;
  const pending = approval === "pending";
  return (
    <span className={cn("inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold", pending ? "bg-gold-50 text-gold-700" : "bg-red-50 text-red-800")}>
      {pending ? "Waiting for approval" : "Not approved"}
    </span>
  );
}
