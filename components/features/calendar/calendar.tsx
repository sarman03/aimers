import { ChevronLeft, ChevronRight } from "lucide-react";
import { headers } from "next/headers";
import Link from "next/link";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/admin/page-header";
import { ButtonLink } from "@/components/ui/button";
import { toDateInput } from "@/lib/admin/dates";
import type { Role } from "@/lib/auth/roles";
import { calendarItem, calendarItems, calendarOptions, type CalendarClass } from "@/lib/calendar/items";
import { dayBars, testBars, testDays } from "@/lib/calendar/layout";
import { calendarHref, longDay, parseCalendar, rangeFor, rangeLabel, shortWeekday, step, VIEWS } from "@/lib/calendar/range";
import { requestNow } from "@/lib/classes/status";
import { cn } from "@/lib/utils";
import { CalendarFilterBar } from "./filters";
import { ClassItem, PlanItem, TestItem, type Open } from "./item";
import { ItemPanel } from "./item-panel";
import { MonthView } from "./month-view";
import { subjectColours } from "./style";
import { TimeGrid, type GridColumn } from "./time-grid";

const ABOUT: Record<Role, string> = {
  admin: "Every class, test and study plan entry. Click a free time to schedule a class, or an item to manage it. All times are India time.",
  teacher: "Your classes, and the classes and tests of your batches. Click a free time to ask for a class. All times are India time.",
  student: "Your live classes, tests and study plan. All times are India time.",
};
const NAMES = { day: "Day", week: "Week", month: "Month" } as const;
const arrow = "inline-flex h-11 w-11 items-center justify-center rounded-lg border border-navy-200 bg-white text-navy-900 hover:bg-navy-50";

/** The whole calendar for one role. The address holds the view, date, filters and open item (docs/superpowers/specs/2026-12-24-calendar-design.md). */
export async function Calendar({ user, searchParams }: { user: { id: string; role: Role }; searchParams: Record<string, string | string[] | undefined> }) {
  const { role } = user;
  const nowMs = requestNow();
  const now = new Date(nowMs);
  const phone = /Mobi/.test((await headers()).get("user-agent") ?? "");
  const state = parseCalendar(searchParams, { now, phone });
  const base = `/${role}/calendar`;
  const { view, date } = state;
  const range = rangeFor(view, date);
  const [data, options, item] = await Promise.all([calendarItems(user, range, state, now), calendarOptions(user), state.item ? calendarItem(user, state.item, now) : null]);

  const today = toDateInput(now);
  const href = (patch: Parameters<typeof calendarHref>[2]) => calendarHref(base, state, patch);
  const open: Open = (ref) => href({ item: ref });
  const colours = subjectColours(options.subjects);
  const classesOn = (day: string) => data.classes.filter((c) => toDateInput(new Date(c.startAt)) === day);
  const testsOn = (day: string) => data.tests.filter((t) => { const d = testDays(t); return d && d.first <= day && day <= d.last; });
  const planOn = (day: string) => data.plan.filter((p) => p.entry.fromDay <= day && day <= p.entry.toDay);
  const scheduleBase = role === "student" ? undefined : `/${role}/classes/new`;
  const empty = data.classes.length === 0 && data.tests.length === 0 && data.plan.length === 0;

  let columns: GridColumn[] = [];
  if (view === "week") {
    columns = range.days.map((day) => ({
      key: day, day, today: day === today, classes: classesOn(day),
      head: (
        <Link href={href({ view: "day", date: day })} aria-label={longDay(day)} aria-current={day === today ? "date" : undefined} className="inline-flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-sm font-semibold text-navy-900 hover:bg-navy-50">
          {shortWeekday(day)} <span className={cn("inline-flex h-7 min-w-7 items-center justify-center rounded-full", day === today && "bg-navy-900 text-white")}>{Number(day.slice(8))}</span>
        </Link>
      ),
    }));
  } else if (view === "day" && role === "admin") {
    const all = [...options.teachers, { value: "none", label: "No teacher set" }];
    const teachers = state.teacher ? all.filter((t) => t.value === state.teacher) : all;
    const known = new Set(options.teachers.map((t) => t.value));
    const of = (t: string) => (c: CalendarClass) => (known.has(c.teacherId) ? c.teacherId : "none") === t;
    columns = teachers.map((t) => ({
      key: t.value, day: date, today: date === today, teacher: t.value === "none" ? undefined : t.value, classes: data.classes.filter(of(t.value)),
      head: <span className="block truncate text-sm font-semibold">{t.label}</span>,
    }));
  } else if (view === "day") {
    columns = [{ key: date, day: date, today: date === today, classes: data.classes, head: <span className="text-sm font-semibold">Classes</span> }];
  }

  const bars = testBars(data.tests, range.days);
  const planBars = dayBars(data.plan, range.days, (p) => ({ first: p.entry.fromDay, last: p.entry.toDay }));
  const strip = (label: string, items: { key: string; bar: (typeof bars)[number] | (typeof planBars)[number]; item: (className: string) => ReactNode }[]) => items.length > 0 && (
    <div className="grid gap-y-1 border-b border-navy-100 py-1.5" style={{ gridTemplateColumns: "3.5rem repeat(7, minmax(7rem, 1fr))" }}>
      <span className="sticky left-0 z-20 row-start-1 bg-white pr-2 text-right text-xs leading-6 text-slate-500">{label}</span>
      {items.map(({ key, bar: b, item }) => (
        <div key={key} className="min-w-0 px-px" style={{ gridColumn: `${b.from + 2} / ${b.to + 3}`, gridRow: b.lane + 1 }}>
          {item(cn(b.before && "rounded-l-none", b.after && "rounded-r-none"))}
        </div>
      ))}
    </div>
  );
  const weekStrip = (
    <>
      {strip("Tests", bars.map((b) => ({ key: b.item.id, bar: b, item: (c) => <TestItem t={b.item} open={open} className={c} /> })))}
      {strip("Plan", planBars.map((b) => ({ key: b.item.id, bar: b, item: (c) => <PlanItem p={b.item} open={open} colours={colours} className={c} /> })))}
    </>
  );
  // On a phone, what runs over several days is listed once above the days instead of in each of them.
  const running = data.plan.filter((p) => p.entry.fromDay !== p.entry.toDay);

  return (
    <>
      <PageHeader title="Calendar" description={ABOUT[role]} action={scheduleBase && <ButtonLink href={scheduleBase}>Schedule class</ButtonLink>} />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <nav aria-label="Change date" className="flex items-center gap-2">
          <Link href={href({ date: step(view, date, -1) })} scroll={false} aria-label={`Previous ${view}`} className={arrow}><ChevronLeft aria-hidden className="h-5 w-5" /></Link>
          <Link href={href({ date: today })} scroll={false} className="inline-flex h-11 items-center rounded-lg border border-navy-200 bg-white px-4 text-sm font-semibold text-navy-900 hover:bg-navy-50">Today</Link>
          <Link href={href({ date: step(view, date, 1) })} scroll={false} aria-label={`Next ${view}`} className={arrow}><ChevronRight aria-hidden className="h-5 w-5" /></Link>
        </nav>
        <h2 aria-live="polite" className="order-last w-full text-xl font-bold sm:order-none sm:w-auto">{rangeLabel(view, date)}</h2>
        <nav aria-label="Calendar view" className="ml-auto flex rounded-lg border border-navy-200 bg-white p-0.5">
          {VIEWS.map((v) => (
            <Link key={v} href={href({ view: v })} scroll={false} aria-current={v === view ? "page" : undefined} className={cn("inline-flex h-10 items-center rounded-md px-3 text-sm font-semibold sm:px-4", v === view ? "bg-navy-900 text-white" : "text-navy-900 hover:bg-navy-50")}>
              {NAMES[v]}
            </Link>
          ))}
        </nav>
      </div>
      <CalendarFilterBar role={role} base={base} state={state} options={options} />

      <div className="mt-5">
        {empty && <p role="status" className="mb-4 rounded-xl bg-white p-4 text-sm text-slate-700 ring-1 ring-navy-100">Nothing scheduled for this {view}{role === "student" ? "." : ", or nothing that matches the filters."}</p>}

        {view === "month" && <MonthView days={range.days} month={date.slice(0, 7)} today={today} classesOn={classesOn} testsOn={testsOn} planOn={planOn} open={open} dayHref={(d) => href({ view: "day", date: d })} colours={colours} />}

        {view === "week" && (
          <>
            <div className="hidden md:block"><TimeGrid columns={columns} strip={weekStrip} open={open} colours={colours} scheduleBase={scheduleBase} serverNow={nowMs} /></div>
            <div className="grid gap-5 md:hidden">
              {running.length > 0 && (
                <section aria-label="Chapters this week">
                  <h3 className="mb-2 font-bold">Chapters this week</h3>
                  <div className="grid gap-2">{running.map((p) => <PlanItem key={p.id} p={p} open={open} colours={colours} detailed />)}</div>
                </section>
              )}
              {range.days.map((day) => {
                const [tests, classes, plan] = [testsOn(day), classesOn(day), planOn(day).filter((p) => !running.includes(p))];
                if (tests.length + classes.length + plan.length === 0) return null;
                return (
                  <section key={day} aria-label={longDay(day)}>
                    <h3 className={cn("mb-2 font-bold", day === today && "text-gold-700")}>{longDay(day).replace(/ \d{4}$/, "")}{day === today && " (today)"}</h3>
                    <div className="grid gap-2">
                      {tests.map((t) => <TestItem key={t.id} t={t} open={open} detailed />)}
                      {classes.map((c) => <ClassItem key={c.id} c={c} open={open} colours={colours} size="row" />)}
                      {plan.map((p) => <PlanItem key={p.id} p={p} open={open} colours={colours} detailed />)}
                    </div>
                  </section>
                );
              })}
            </div>
          </>
        )}

        {view === "day" && (
          <>
            {data.tests.length > 0 && <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{data.tests.map((t) => <TestItem key={t.id} t={t} open={open} detailed />)}</div>}
            {data.plan.length > 0 && <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{data.plan.map((p) => <PlanItem key={p.id} p={p} open={open} colours={colours} detailed />)}</div>}
            <TimeGrid columns={columns} open={open} colours={colours} scheduleBase={scheduleBase} serverNow={nowMs} />
          </>
        )}
      </div>

      {data.undated.length > 0 && (
        <section aria-labelledby="any-time" className="mt-8">
          <h2 id="any-time" className="text-lg font-bold">Tests open any time</h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{data.undated.map((t) => <TestItem key={t.id} t={t} open={open} detailed />)}</div>
        </section>
      )}
      {state.item && <ItemPanel item={item} role={role} closeHref={href({})} serverNow={nowMs} />}
    </>
  );
}
