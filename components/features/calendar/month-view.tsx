import Link from "next/link";
import type { CalendarClass, CalendarPlan, CalendarTest } from "@/lib/calendar/items";
import { longDay, shortWeekday } from "@/lib/calendar/range";
import { cn } from "@/lib/utils";
import { ClassItem, PlanItem, TestItem, type Open } from "./item";
import type { Colours } from "./style";

const SHOWN = 3;

/** A month of whole weeks. Each day lists up to three items; phones show dots, and tapping a day opens it. */
export function MonthView({ days, month, today, classesOn, testsOn, planOn, open, dayHref, colours }: {
  days: string[]; month: string; today: string; classesOn: (day: string) => CalendarClass[]; testsOn: (day: string) => CalendarTest[]; planOn: (day: string) => CalendarPlan[];
  open: Open; dayHref: (day: string) => string; colours: Colours;
}) {
  return (
    <div className="overflow-hidden rounded-2xl border border-navy-100 bg-white">
      <div className="grid grid-cols-7 border-b border-navy-100 text-center text-xs font-semibold text-slate-600" aria-hidden>
        {days.slice(0, 7).map((d) => <span key={d} className="py-2">{shortWeekday(d)}</span>)}
      </div>
      <ul className="grid grid-cols-7">
        {days.map((d, i) => {
          const classes = classesOn(d);
          const tests = testsOn(d);
          // Planned tests before chapters, so they are never the ones left out.
          const plan = planOn(d).sort((a, b) => Number(b.entry.kind === "test") - Number(a.entry.kind === "test"));
          const total = classes.length + tests.length + plan.length;
          const items = [
            ...classes.map((c) => <ClassItem key={c.id} c={c} open={open} colours={colours} size="line" />),
            ...tests.map((t) => <TestItem key={t.id} t={t} open={open} />),
            ...plan.map((p) => <PlanItem key={p.id} p={p} open={open} colours={colours} />),
          ];
          // Never "+1 more": the item itself fits in that line.
          const shown = total > SHOWN + 1 ? SHOWN : total;
          return (
            <li key={d} className={cn("relative min-h-16 min-w-0 border-navy-100 p-1 md:min-h-32 md:p-1.5", i >= 7 && "border-t", i % 7 > 0 && "border-l", !d.startsWith(month) && "bg-mist/70")}>
              <Link
                href={dayHref(d)}
                prefetch={false}
                aria-label={`${longDay(d)}, ${total === 0 ? "nothing scheduled" : total === 1 ? "1 item" : `${total} items`}`}
                aria-current={d === today ? "date" : undefined}
                className={cn(
                  "flex h-7 w-7 items-center justify-center rounded-full text-sm font-semibold after:absolute after:inset-0 after:content-[''] hover:bg-navy-50 md:after:hidden",
                  d === today ? "bg-navy-900 text-white hover:bg-navy-700" : d.startsWith(month) ? "text-navy-900" : "text-slate-500",
                )}
              >
                {Number(d.slice(8))}
              </Link>
              <span aria-hidden className="mt-1 flex flex-wrap gap-1 px-1 md:hidden">
                {classes.slice(0, 4).map((c) => <span key={c.id} className={cn("h-1.5 w-1.5 rounded-full", c.status === "cancelled" ? "bg-slate-300" : colours.dot(c.subjectId))} />)}
                {tests.length > 0 && <span className="h-1.5 w-3 rounded-full bg-navy-900" />}
                {plan.some((p) => p.entry.kind === "test") && <span className="h-1.5 w-3 rounded-full ring-1 ring-inset ring-navy-900" />}
              </span>
              <div className="mt-1 hidden gap-1 md:grid">
                {items.slice(0, shown)}
                {total > shown && <Link href={dayHref(d)} prefetch={false} className="rounded px-1.5 py-0.5 text-xs font-semibold text-navy-800 hover:bg-navy-50">+{total - shown} more</Link>}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
