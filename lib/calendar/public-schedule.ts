import type { ScheduleEntry } from "@/lib/content/schedule";
import { addDays, rangeLabel, step, weekStart } from "./range";

/** Which part of a public schedule to show. Days are "YYYY-MM-DD" in India time and entries are in date order. */
export type SchedulePeriod = "week" | "month";

const startOf = (p: SchedulePeriod, day: string) => (p === "week" ? weekStart(day) : `${day.slice(0, 7)}-01`);
const endOf = (p: SchedulePeriod, day: string) => (p === "week" ? addDays(weekStart(day), 6) : addDays(step("month", startOf("month", day), 1), -1));

/** The first day from today on with something, or the last one when it is all over. */
export function firstDay(entries: ScheduleEntry[], today: string): string {
  return entries.find((e) => e.day >= today)?.day ?? entries[entries.length - 1]?.day ?? today;
}

export function periodView(entries: ScheduleEntry[], p: SchedulePeriod, day: string) {
  const [from, to] = [startOf(p, day), endOf(p, day)];
  return {
    label: rangeLabel(p, day),
    entries: entries.filter((e) => e.day >= from && e.day <= to),
    // Straight to the nearest week or month that has something, so nobody clicks through empty ones.
    previous: entries.findLast((e) => e.day < from)?.day ?? null,
    next: entries.find((e) => e.day > to)?.day ?? null,
  };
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
