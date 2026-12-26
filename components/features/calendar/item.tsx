import { ClipboardCheck, ClipboardList } from "lucide-react";
import Link from "next/link";
import type { CalendarClass, CalendarPlan, CalendarTest } from "@/lib/calendar/items";
import { formatDateTime, formatTime } from "@/lib/format";
import { PLAN_LABELS, planDays } from "@/lib/plan/labels";
import { cn } from "@/lib/utils";
import { HOUR_PX, type Colours } from "./style";

export type Open = (ref: string) => string;

function classState(c: CalendarClass): string {
  if (c.status === "cancelled") return "Cancelled";
  if (c.approval === "pending") return "Waiting for approval";
  if (c.approval === "declined") return "Not approved";
  return { scheduled: "", rescheduled: "Rescheduled", live: "Live now", completed: "Completed" }[c.status];
}

/** A class: a box in the hour grid, a row in lists, or one line in the month. */
export function ClassItem({ c, open, colours, size, className }: { c: CalendarClass; open: Open; colours: Colours; size: "box" | "row" | "line"; className?: string }) {
  const state = classState(c);
  const cancelled = c.status === "cancelled";
  // A box is as tall as the class is long, so it shows only the lines that fit (15px each).
  const lines = size === "box" ? Math.max(1, Math.floor(((c.durationMin / 60) * HOUR_PX - 10) / 15)) : 4;
  const time = `${formatTime(c.startAt)} to ${formatTime(c.endAt)}`;
  return (
    <Link
      href={open(`class:${c.id}`)}
      scroll={false}
      prefetch={false}
      data-calendar-item
      aria-label={[c.title, c.subject, time, c.teacher, state].filter(Boolean).join(", ")}
      className={cn(
        "block overflow-hidden rounded-lg border border-l-4 border-transparent text-left leading-tight transition hover:brightness-95 focus-visible:z-20",
        colours.box(c.subjectId),
        c.approval !== "approved" && !cancelled && "border-y-navy-300 border-r-navy-300 border-dashed bg-white",
        cancelled && "border-l-slate-400 bg-slate-100 text-slate-600",
        c.status === "completed" && "opacity-75",
        size === "box" && "h-full px-2 py-1 text-xs",
        size === "row" && "px-3 py-2.5 text-sm",
        size === "line" && "truncate px-1.5 py-1 text-xs",
        className,
      )}
    >
      {size === "line" ? (
        <><span className="tabular-nums">{formatTime(c.startAt)}</span> <span className={cn("font-semibold", cancelled && "line-through")}>{c.title}</span></>
      ) : (
        [
          <span key="title" className={cn("block truncate font-bold", cancelled && "line-through")}>{c.title}</span>,
          state && <span key="state" className={cn("block truncate font-semibold", c.status === "live" && !cancelled && "text-emerald-800")}>{state}</span>,
          <span key="time" className="block truncate">{size === "row" ? time : formatTime(c.startAt)} · {c.subject}</span>,
          c.teacher && <span key="teacher" className="block truncate opacity-80">{c.teacher}</span>,
        ].filter(Boolean).slice(0, lines)
      )}
    </Link>
  );
}

/** "Opens …, closes …", or whichever the test has. */
export function testWindow(t: CalendarTest): string {
  const parts = [t.windowStart && `Opens ${formatDateTime(t.windowStart)}`, t.windowEnd && `closes ${formatDateTime(t.windowEnd)}`].filter(Boolean).join(", ");
  return parts ? parts[0].toUpperCase() + parts.slice(1) : "Open any time";
}

export function TestItem({ t, open, detailed, className }: { t: CalendarTest; open: Open; detailed?: boolean; className?: string }) {
  const state = { draft: "Draft", published: "", closed: "Closed" }[t.status];
  const only = t.windowStart && !t.windowEnd ? "Opens: " : !t.windowStart && t.windowEnd ? "Closes: " : "";
  return (
    <Link
      href={open(`test:${t.id}`)}
      scroll={false}
      prefetch={false}
      data-calendar-item
      aria-label={["Test", t.title, testWindow(t), state].filter(Boolean).join(", ")}
      className={cn(
        "flex min-w-0 items-start gap-1.5 rounded-lg bg-navy-900 px-2 py-1 text-xs font-semibold text-white transition hover:bg-navy-700 focus-visible:z-20",
        t.status === "draft" && "border border-dashed border-navy-300 bg-white text-navy-900 hover:bg-navy-50",
        t.status === "closed" && "bg-slate-500 hover:bg-slate-600",
        detailed && "px-3 py-2.5 text-sm",
        className,
      )}
    >
      <ClipboardCheck aria-hidden className="mt-px h-3.5 w-3.5 shrink-0" />
      <span className="min-w-0">
        <span className="block truncate">{only}{t.title}{state && ` (${state})`}</span>
        {detailed && <span className="block text-xs font-normal opacity-85">{testWindow(t)}</span>}
      </span>
    </Link>
  );
}

/** A line of the study plan: whole days, so it never sits in the hours. Planned tests look like tests to come. */
export function PlanItem({ p: { id, entry }, open, colours, detailed, className }: { p: CalendarPlan; open: Open; colours: Colours; detailed?: boolean; className?: string }) {
  const test = entry.kind === "test";
  const label = test ? "Planned test" : PLAN_LABELS[entry.kind];
  return (
    <Link
      href={open(`plan:${id}`)}
      scroll={false}
      prefetch={false}
      data-calendar-item
      aria-label={[label, entry.title, entry.subject, planDays(entry)].join(", ")}
      className={cn(
        "flex min-w-0 items-start gap-1.5 rounded-lg border px-2 py-1 text-xs transition hover:brightness-95 focus-visible:z-20",
        test ? "border-dashed border-navy-700 bg-white font-semibold text-navy-900" : cn("border-l-4 border-transparent font-medium", colours.box(entry.subjectId)),
        detailed && "px-3 py-2.5 text-sm",
        className,
      )}
    >
      {test && <ClipboardList aria-hidden className="mt-px h-3.5 w-3.5 shrink-0" />}
      <span className="min-w-0">
        <span className="block truncate">{!test && !detailed && `${label}: `}{entry.title}</span>
        {detailed && <span className="block text-xs font-normal opacity-85">{[label, entry.subject, planDays(entry)].join(" · ")}</span>}
      </span>
    </Link>
  );
}
