"use client";

import { Check, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { subjectColours, type Colours } from "@/components/features/calendar/style";
import { todayInIndia } from "@/lib/auth/age";
import { bySubject, firstDay, groupBy, stepState, weekView, type StepState, type Unit } from "@/lib/calendar/public-schedule";
import { formatDayRange, longDay, rangeLabel, shortWeekday } from "@/lib/calendar/range";
import type { PublicSchedule, ScheduleEntry } from "@/lib/content/schedule";
import { ALL_SUBJECTS, PLAN_LABELS } from "@/lib/plan/labels";
import { cn } from "@/lib/utils";

type View = "week" | "subject" | "tests" | "full";
const never = () => () => {};
const arrow = "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-navy-200 bg-white text-navy-900 hover:bg-navy-50 disabled:opacity-40";
const pill = (on: boolean) => cn("inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold", on ? "bg-navy-900 text-white" : "text-navy-900 hover:bg-white");

const dates = (e: { day: string; toDay: string }) => (e.day === e.toDay ? `${shortWeekday(e.day)} ${formatDayRange(e.day, e.day)}` : formatDayRange(e.day, e.toDay));
/** A planned test without its time yet. Everything else without a time simply has none. */
const timeText = (e: ScheduleEntry) => e.time || (e.kind === "test" ? "Time soon" : "");

function Badge({ children, tone = "gold" }: { children: ReactNode; tone?: "gold" | "navy" }) {
  return <span className={cn("inline-flex shrink-0 rounded-full px-2 py-0.5 text-xs font-bold", tone === "gold" ? "bg-gold-300/30 text-gold-700" : "bg-navy-900 text-white")}>{children}</span>;
}

function Dot({ subject, colours }: { subject: string; colours: Colours }) {
  return <span aria-hidden className={cn("mt-2 h-2 w-2 shrink-0 rounded-full", subject && subject !== ALL_SUBJECTS ? colours.dot(subject) : "bg-navy-900")} />;
}

/** One line: what it is, whose subject, and its time when it has one. */
function Line({ e, colours, withDates }: { e: ScheduleEntry; colours: Colours; withDates?: boolean }) {
  const what = [e.subject, e.kind === "test" && e.time && e.label !== "Test" ? `${e.label} opens` : e.label, e.teacher, e.batch];
  return (
    <li className="flex items-start gap-3 px-4 py-3 sm:px-5">
      <Dot subject={e.subject} colours={colours} />
      <div className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-4">
        <div className="min-w-0 flex-1 basis-48 [overflow-wrap:anywhere]">
          <p className="font-semibold text-navy-900">{e.title}</p>
          <p className="text-sm text-slate-600">{what.filter(Boolean).join(" · ")}{withDates && e.toDay !== e.day && ` · to ${formatDayRange(e.toDay, e.toDay)}`}</p>
          {e.syllabus && <p className="mt-0.5 whitespace-pre-line text-sm text-slate-600">{e.syllabus}</p>}
        </div>
        {timeText(e) && <p className={cn("text-sm tabular-nums", e.time ? "font-semibold text-navy-900" : "text-slate-600")}>{timeText(e)}</p>}
      </div>
    </li>
  );
}

function Days({ entries, today, colours }: { entries: ScheduleEntry[]; today: string; colours: Colours }) {
  return (
    <ol className="grid gap-5">
      {groupBy(entries, (e) => e.day).map((d) => (
        <li key={d.key}>
          <h4 className="flex flex-wrap items-center gap-2 text-sm font-bold text-navy-900">{longDay(d.key)}{d.key === today && <Badge>Today</Badge>}</h4>
          <ul className="mt-2 divide-y divide-navy-100 rounded-[20px] border border-navy-100 bg-white">{d.entries.map((e, i) => <Line key={i} e={e} colours={colours} withDates />)}</ul>
        </li>
      ))}
    </ol>
  );
}

function Week({ entries, today, colours }: { entries: ScheduleEntry[]; today: string; colours: Colours }) {
  const [picked, setPicked] = useState<string | null>(null);
  const shown = weekView(entries, picked ?? firstDay(entries, today));
  // Chapters run over several days, so they are listed once, above the days.
  const chapters = shown.entries.filter((e) => e.kind === "classes" || e.day !== e.toDay);
  const rest = shown.entries.filter((e) => !chapters.includes(e));
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <button type="button" aria-label="Earlier week" disabled={!shown.previous} onClick={() => setPicked(shown.previous)} className={arrow}><ChevronLeft aria-hidden className="h-5 w-5" /></button>
        <h3 aria-live="polite" className="text-center font-display text-lg font-bold text-navy-900">{shown.label}</h3>
        <button type="button" aria-label="Later week" disabled={!shown.next} onClick={() => setPicked(shown.next)} className={arrow}><ChevronRight aria-hidden className="h-5 w-5" /></button>
      </div>
      {chapters.length > 0 && (
        <div className="mt-5">
          <h4 className="text-sm font-bold text-navy-900">Chapters this week</h4>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {chapters.map((e, i) => (
              <li key={i} className={cn("rounded-xl border-l-4 px-4 py-3 [overflow-wrap:anywhere]", colours.box(e.subject))}>
                <p className="flex flex-wrap items-center gap-x-2 text-xs font-semibold">{e.subject}{e.kind !== "classes" && ` · ${e.label}`}{stepState(e, today) === "now" && <Badge tone="navy">Now</Badge>}</p>
                <p className="mt-0.5 font-semibold">{e.title}</p>
                <p className="text-sm">{[dates(e), e.batch].filter(Boolean).join(" · ")}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
      {rest.length > 0 && <div className="mt-6"><Days entries={rest} today={today} colours={colours} /></div>}
    </>
  );
}

const STATE_TEXT: Record<StepState, string> = { done: "Done", now: "Now", next: "" };

/** The syllabus is left to the other views: here the card already names the chapters. */
function Step({ e, unit, today }: { e: ScheduleEntry; unit: Unit; today: string }) {
  const state = stepState(e, today);
  const label = e.kind === "class" ? "Class" : PLAN_LABELS[e.kind];
  const title = e.title.toLowerCase() !== unit.name.toLowerCase() ? e.title : "";
  return (
    <li className="flex gap-3">
      <span aria-hidden className={cn("mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2", state === "done" ? "border-emerald-700 bg-emerald-700 text-white" : state === "now" ? "border-gold-500 bg-gold-300" : "border-navy-200 bg-white")}>
        {state === "done" && <Check className="h-3 w-3" strokeWidth={3} />}
      </span>
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <p className="text-sm font-bold text-navy-900">{label}{STATE_TEXT[state] && <span className={cn("ml-2 text-xs font-semibold", state === "now" ? "text-gold-700" : "text-emerald-800")}>{STATE_TEXT[state]}</span>}</p>
        <p className="text-sm text-slate-700">{[dates(e), e.kind === "test" && (e.time || "time soon")].filter(Boolean).join(", ")}</p>
        {title && <p className="text-sm text-slate-600">{title}</p>}
      </div>
    </li>
  );
}

function Subjects({ entries, today, colours }: { entries: ScheduleEntry[]; today: string; colours: Colours }) {
  const subjects = bySubject(entries);
  const [picked, setPicked] = useState(subjects[0]?.subject);
  const shown = subjects.find((s) => s.subject === picked) ?? subjects[0];
  return (
    <>
      <div role="group" aria-label="Subject" className="flex flex-wrap gap-2">
        {subjects.map((s) => (
          <button key={s.subject} type="button" aria-pressed={s === shown} onClick={() => setPicked(s.subject)} className={cn("inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold", s === shown ? "border-navy-900 bg-navy-900 text-white" : "border-navy-200 bg-white text-navy-900 hover:bg-navy-50")}>
            <span aria-hidden className={cn("h-2.5 w-2.5 rounded-full", s.subject === ALL_SUBJECTS ? "bg-navy-900" : colours.dot(s.subject), s === shown && "ring-2 ring-white")} />{s.subject}
          </button>
        ))}
      </div>
      <ol className="mt-5 grid gap-3">
        {shown.units.map((u) => {
          const state = stepState(u, today);
          return (
            <li key={u.name} className={cn("rounded-[20px] border bg-white p-4 sm:p-5", state === "now" ? "border-gold-500 ring-1 ring-gold-500" : "border-navy-100")}>
              <h4 className="flex flex-wrap items-center gap-x-3 gap-y-1 font-display text-base font-bold text-navy-900 [overflow-wrap:anywhere]">{u.name}{state === "now" && <Badge>In progress</Badge>}</h4>
              <ol className="mt-3 grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))]">{u.steps.map((e, i) => <Step key={i} e={e} unit={u} today={today} />)}</ol>
            </li>
          );
        })}
      </ol>
    </>
  );
}

function Fold({ title, note, open, children }: { title: string; note: string; open?: boolean; children: ReactNode }) {
  return (
    <details open={open} className="group rounded-[20px] bg-mist px-4 sm:px-5">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
        <h3 className="font-display text-lg font-bold text-navy-900">{title}</h3>
        <span className="flex items-center gap-3 text-sm text-slate-600">{note}<ChevronDown aria-hidden className="h-5 w-5 text-gold-700 transition group-open:rotate-180" /></span>
      </summary>
      <div className="pb-5">{children}</div>
    </details>
  );
}

const tests = (n: number) => `${n} ${n === 1 ? "test" : "tests"}`;

function Tests({ entries, today, colours }: { entries: ScheduleEntry[]; today: string; colours: Colours }) {
  const [over, ahead] = [entries.filter((e) => e.toDay < today), entries.filter((e) => e.toDay >= today)];
  return (
    <div className="grid gap-5">
      {over.length > 0 && <Fold title="Finished tests" note={tests(over.length)} open={ahead.length === 0}><Days entries={over} today={today} colours={colours} /></Fold>}
      {ahead.length > 0 && <Days entries={ahead} today={today} colours={colours} />}
    </div>
  );
}

function count(entries: ScheduleEntry[]): string {
  const n = entries.filter((e) => e.kind === "test").length;
  const chapters = entries.filter((e) => e.kind === "classes").length;
  const classes = entries.filter((e) => e.kind === "class").length;
  return [chapters && `${chapters} ${chapters === 1 ? "chapter" : "chapters"}`, classes && `${classes} ${classes === 1 ? "class" : "classes"}`, n && tests(n)].filter(Boolean).join(", ");
}

/** The dates of a course or test series: this week, each subject step by step, every test, or all of it. */
export function ScheduleView({ schedule: { entries, subjects, asOf } }: { schedule: PublicSchedule }) {
  // The page is cached, so its "today" can be hours old; the browser puts in the real one.
  const today = useSyncExternalStore(never, () => todayInIndia(), () => asOf);
  const colours = subjectColours(subjects.map((value) => ({ value })));
  const testEntries = entries.filter((e) => e.kind === "test");
  // A test series: all of it is tests, so the whole list comes first and "All tests" would only repeat it.
  const testsOnly = testEntries.length === entries.length;
  const views: [View, string][] = testsOnly ? [
    ["full", "All tests"],
    ...(entries.some((e) => e.unit !== null) ? [["subject", "By subject"] as [View, string]] : []),
    ["week", "Week"],
  ] : [
    ["week", "Week"],
    ...(entries.some((e) => e.unit !== null) ? [["subject", "By subject"] as [View, string]] : []),
    ...(testEntries.length > 0 ? [["tests", "All tests"] as [View, string]] : []),
    ["full", "Full schedule"],
  ];
  const [picked, setView] = useState<View | null>(null);
  const view = picked ?? views[0][0];
  const openMonth = firstDay(entries, today).slice(0, 7);
  const props = { entries, today, colours };
  return (
    <div>
      <div role="group" aria-label="Show" className="inline-flex max-w-full flex-wrap gap-1 rounded-2xl bg-mist p-1">
        {views.map(([v, label]) => <button key={v} type="button" aria-pressed={v === view} onClick={() => setView(v)} className={pill(v === view)}>{label}</button>)}
      </div>
      <div className="mt-5">
        {view === "week" && <Week {...props} />}
        {view === "subject" && <Subjects {...props} />}
        {view === "tests" && <Tests {...props} entries={testEntries} />}
        {view === "full" && (
          <div className="grid gap-3">
            {groupBy(entries, (e) => e.day.slice(0, 7)).map((m) => (
              <Fold key={m.key} title={rangeLabel("month", `${m.key}-01`)} note={count(m.entries)} open={m.key === openMonth}><Days entries={m.entries} today={today} colours={colours} /></Fold>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
