"use client";

import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { todayInIndia } from "@/lib/auth/age";
import { firstDay, groupBy, periodView, type SchedulePeriod } from "@/lib/calendar/public-schedule";
import { longDay, rangeLabel } from "@/lib/calendar/range";
import type { PublicSchedule, ScheduleEntry } from "@/lib/content/schedule";
import { cn } from "@/lib/utils";

const VIEWS = [["week", "Week"], ["month", "Month"], ["full", "Full schedule"]] as const;
type View = (typeof VIEWS)[number][0];
const never = () => () => {};
const arrow = "inline-flex h-11 w-11 items-center justify-center rounded-full border border-navy-200 bg-white text-navy-900 hover:bg-navy-50 disabled:opacity-40";

function Days({ entries, today }: { entries: ScheduleEntry[]; today: string }) {
  return (
    <ol className="grid gap-5">
      {groupBy(entries, (e) => e.day).map((d) => (
        <li key={d.key}>
          <h4 className="text-sm font-bold text-navy-900">{longDay(d.key)}{d.key === today && <span className="ml-2 rounded-full bg-gold-300/30 px-2 py-0.5 text-xs text-gold-700">Today</span>}</h4>
          <ul className="mt-2 divide-y divide-navy-100 rounded-[20px] border border-navy-100 bg-white">
            {d.entries.map((e, i) => (
              <li key={i} className="grid grid-cols-[5rem_1fr] items-baseline gap-3 px-4 py-3 sm:grid-cols-[6rem_1fr] sm:px-5">
                <span className="text-sm font-semibold tabular-nums text-navy-900">{e.time}</span>
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  <span className="block font-semibold text-navy-900">{e.title}</span>
                  <span className="block text-sm text-slate-600">{[e.kind === "test" ? `${e.label} opens` : e.label, e.teacher, e.batch].filter(Boolean).join(" · ")}</span>
                </span>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

/** A course's or test series' dates on the website: one week, one month or all of it, as a list that suits phones. */
export function PublicScheduleList({ schedule: { entries, asOf } }: { schedule: PublicSchedule }) {
  // The page is cached, so its "today" can be hours old; the browser puts in the real one.
  const today = useSyncExternalStore(never, () => todayInIndia(), () => asOf);
  const [view, setView] = useState<View>("week");
  const [picked, setPicked] = useState<string | null>(null);
  const day = picked ?? firstDay(entries, today);
  const period: SchedulePeriod | null = view === "full" ? null : view;
  const shown = period && periodView(entries, period, day);
  const openMonth = firstDay(entries, today).slice(0, 7);
  return (
    <div>
      <div role="group" aria-label="Show" className="inline-flex max-w-full flex-wrap gap-1 rounded-2xl bg-mist p-1">
        {VIEWS.map(([v, label]) => (
          <button key={v} type="button" aria-pressed={v === view} onClick={() => setView(v)} className={cn("min-h-11 rounded-xl px-4 text-sm font-semibold", v === view ? "bg-navy-900 text-white" : "text-navy-900 hover:bg-white")}>{label}</button>
        ))}
      </div>
      {shown ? (
        <>
          <div className="mt-5 flex items-center justify-between gap-3">
            <button type="button" aria-label={`Earlier ${period}`} disabled={!shown.previous} onClick={() => setPicked(shown.previous)} className={arrow}><ChevronLeft aria-hidden className="h-5 w-5" /></button>
            <h3 aria-live="polite" className="text-center font-display text-lg font-bold text-navy-900">{shown.label}</h3>
            <button type="button" aria-label={`Later ${period}`} disabled={!shown.next} onClick={() => setPicked(shown.next)} className={arrow}><ChevronRight aria-hidden className="h-5 w-5" /></button>
          </div>
          <div className="mt-5"><Days entries={shown.entries} today={today} /></div>
        </>
      ) : (
        <div className="mt-5 grid gap-3">
          {groupBy(entries, (e) => e.day.slice(0, 7)).map((m) => (
            <details key={m.key} open={m.key === openMonth} className="group rounded-[20px] bg-mist px-4 sm:px-5">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
                <h3 className="font-display text-lg font-bold text-navy-900">{rangeLabel("month", `${m.key}-01`)}</h3>
                <span className="flex items-center gap-3 text-sm text-slate-600">{count(m.entries)}<ChevronDown aria-hidden className="h-5 w-5 text-gold-700 transition group-open:rotate-180" /></span>
              </summary>
              <div className="pb-5"><Days entries={m.entries} today={today} /></div>
            </details>
          ))}
        </div>
      )}
    </div>
  );
}

function count(entries: ScheduleEntry[]): string {
  const tests = entries.filter((e) => e.kind === "test").length;
  const classes = entries.length - tests;
  return [classes && `${classes} ${classes === 1 ? "class" : "classes"}`, tests && `${tests} ${tests === 1 ? "test" : "tests"}`].filter(Boolean).join(", ");
}
