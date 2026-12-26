import type { ScheduleEntry } from "@/lib/content/schedule";
import { addDays, rangeLabel, weekStart } from "./range";

/** Which part of a schedule to show. Days are "YYYY-MM-DD" in India time and entries are in order of their first day. */

/** The first day from today on with something, or the last one when it is all over. */
export function firstDay(entries: ScheduleEntry[], today: string): string {
  const next = entries.filter((e) => e.toDay >= today).map((e) => (e.day > today ? e.day : today)).sort()[0];
  return next ?? entries.map((e) => e.toDay).sort().at(-1) ?? today;
}

export function weekView(entries: ScheduleEntry[], day: string) {
  const from = weekStart(day);
  const to = addDays(from, 6);
  // Straight to the nearest week that has something, so nobody clicks through empty ones. Something that lasts several
  // weeks counts in each of them.
  const before = entries.filter((e) => e.day < from).map((e) => (e.toDay < from ? e.toDay : addDays(from, -1))).sort().at(-1);
  const after = entries.filter((e) => e.toDay > to).map((e) => (e.day > to ? e.day : addDays(to, 1))).sort()[0];
  return { label: rangeLabel("week", day), entries: entries.filter((e) => e.day <= to && e.toDay >= from), previous: before ?? null, next: after ?? null };
}

/** Entries under each day, or each month, in order. */
export function groupBy(entries: ScheduleEntry[], key: (e: ScheduleEntry) => string): { key: string; entries: ScheduleEntry[] }[] {
  const out: { key: string; entries: ScheduleEntry[] }[] = [];
  for (const e of entries) {
    const k = key(e);
    if (out[out.length - 1]?.key !== k) out.push({ key: k, entries: [] });
    out[out.length - 1].entries.push(e);
  }
  return out;
}

export type StepState = "done" | "now" | "next";
export const stepState = (e: { day: string; toDay: string }, today: string): StepState => (e.toDay < today ? "done" : e.day <= today ? "now" : "next");

export type Unit = { name: string; day: string; toDay: string; steps: ScheduleEntry[] };

/** The study plan as subjects, each with its units in date order and every unit's steps: classes, PYQs, test. */
export function bySubject(entries: ScheduleEntry[]): { subject: string; units: Unit[] }[] {
  const subjects = new Map<string, Map<string, Unit>>();
  for (const e of entries) {
    if (e.unit === null) continue;
    const units = subjects.get(e.subject) ?? subjects.set(e.subject, new Map()).get(e.subject)!;
    const name = e.unit || e.title;
    const u = units.get(name.toLowerCase());
    if (!u) units.set(name.toLowerCase(), { name, day: e.day, toDay: e.toDay, steps: [e] });
    else {
      u.steps.push(e);
      if (e.toDay > u.toDay) u.toDay = e.toDay;
    }
  }
  return [...subjects].map(([subject, units]) => ({ subject, units: [...units.values()] }));
}
