import { toDateInput, toDateTimeInput } from "@/lib/admin/dates";

const FIRST_HOUR = 8;
const LAST_HOUR = 21;

/** Minutes after midnight in India. */
export function minuteOfDay(iso: string): number {
  const [h, m] = toDateTimeInput(new Date(iso)).slice(11).split(":").map(Number);
  return h * 60 + m;
}

type Timed = { id: string; startAt: string; durationMin: number };

/** The hours to draw: 8:00 to 21:00, stretched when a class falls outside. */
export function hourRange(items: Timed[]): { start: number; end: number } {
  let [start, end] = [FIRST_HOUR, LAST_HOUR];
  for (const i of items) {
    const from = minuteOfDay(i.startAt);
    start = Math.min(start, Math.floor(from / 60));
    end = Math.max(end, Math.min(24, Math.ceil((from + i.durationMin) / 60)));
  }
  return { start, end };
}

export type Placed<T> = { item: T; startMin: number; endMin: number; column: number; columns: number };

/** Puts one day's classes side by side where they overlap. Back-to-back classes don't overlap. */
export function placeDay<T extends Timed>(items: T[]): Placed<T>[] {
  const sorted = items
    .map((item) => ({ item, startMin: minuteOfDay(item.startAt), endMin: Math.min(1440, minuteOfDay(item.startAt) + item.durationMin), column: 0, columns: 1 }))
    .sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);
  let group: Placed<T>[] = [];
  let groupEnd = -1;
  const close = () => {
    const columns = Math.max(0, ...group.map((g) => g.column)) + 1;
    for (const g of group) g.columns = columns;
    group = [];
  };
  for (const p of sorted) {
    if (p.startMin >= groupEnd) close();
    const taken = new Set(group.filter((g) => g.endMin > p.startMin).map((g) => g.column));
    while (taken.has(p.column)) p.column++;
    group.push(p);
    groupEnd = group.length === 1 ? p.endMin : Math.max(groupEnd, p.endMin);
  }
  close();
  return sorted;
}

type Windowed = { id: string; windowStart: string | null; windowEnd: string | null };

/** The first and last day a test is on; one with only an opening or closing time is on that day. Null without dates. */
export function testDays(t: Windowed): { first: string; last: string } | null {
  const start = t.windowStart ?? t.windowEnd;
  if (!start) return null;
  // Closing at midnight belongs to the day before.
  const lastOf = (iso: string) => toDateInput(new Date(Date.parse(iso) - 1));
  const last = t.windowEnd ? lastOf(t.windowEnd) : toDateInput(new Date(start));
  return { first: t.windowStart ? toDateInput(new Date(t.windowStart)) : last, last };
}

export type TestBar<T> = { item: T; from: number; to: number; lane: number; before: boolean; after: boolean };

/** Bars across the shown days, each in the first lane with room. `before`/`after`: it carries on outside them. */
export function testBars<T extends Windowed>(tests: T[], days: string[]): TestBar<T>[] {
  return dayBars(tests, days, testDays);
}

/** The same for anything that lasts whole days. */
export function dayBars<T>(items: T[], days: string[], daysOf: (item: T) => { first: string; last: string } | null): TestBar<T>[] {
  const lanes: number[] = [];
  return items
    .flatMap((item) => {
      const d = daysOf(item);
      return d && d.last >= days[0] && d.first <= days[days.length - 1] ? [{ item, ...d }] : [];
    })
    .sort((a, b) => a.first.localeCompare(b.first) || b.last.localeCompare(a.last))
    .map(({ item, first, last }) => {
      const before = first < days[0];
      const after = last > days[days.length - 1];
      const from = before ? 0 : days.indexOf(first);
      const to = after ? days.length - 1 : days.indexOf(last);
      let lane = lanes.findIndex((end) => end < from);
      if (lane < 0) lane = lanes.length;
      lanes[lane] = to;
      return { item, from, to, lane, before, after };
    });
}
