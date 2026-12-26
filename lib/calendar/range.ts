import { istDate, toDateInput } from "@/lib/admin/dates";

/** Date maths for the calendar. A "day" is always a "YYYY-MM-DD" string in India time; weeks start on Monday. */
export const VIEWS = ["day", "week", "month"] as const;
export type CalendarView = (typeof VIEWS)[number];
export const KINDS = ["", "class", "test", "plan"] as const;
export const STATUSES = ["", "pending", "scheduled", "cancelled", "all"] as const;

export type CalendarFilters = {
  /** A faculty id, or "none" for classes with no teacher. */
  teacher: string;
  course: string; batch: string; subject: string;
  kind: (typeof KINDS)[number];
  /** "" is everything except declined requests. */
  status: (typeof STATUSES)[number];
  /** Teachers: only classes they teach. */
  mine: boolean;
};
export type CalendarState = CalendarFilters & { view: CalendarView; date: string; item: string };

const DAY_MS = 86_400_000;
const utc = (day: string) => new Date(`${day}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);

export const addDays = (day: string, n: number): string => iso(new Date(utc(day).getTime() + n * DAY_MS));
export const weekStart = (day: string): string => addDays(day, -((utc(day).getUTCDay() + 6) % 7));
export const isDay = (v: string): boolean => /^(19|20)\d{2}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(utc(v).getTime()) && iso(utc(v)) === v;

/** The days a view shows, and the moments they start and end. A month shows whole weeks. */
export function rangeFor(view: CalendarView, date: string): { days: string[]; from: Date; to: Date } {
  let first = date;
  let count = 1;
  if (view === "week") {
    first = weekStart(date);
    count = 7;
  } else if (view === "month") {
    first = weekStart(`${date.slice(0, 7)}-01`);
    const lastOfMonth = addDays(step("month", `${date.slice(0, 7)}-01`, 1), -1);
    count = (utc(addDays(weekStart(lastOfMonth), 7)).getTime() - utc(first).getTime()) / DAY_MS;
  }
  const days = Array.from({ length: count }, (_, i) => addDays(first, i));
  return { days, from: istDate(first), to: istDate(addDays(first, count)) };
}

/** The date to show after pressing next (1) or previous (-1). 31 January's next month is 28 or 29 February. */
export function step(view: CalendarView, date: string, dir: 1 | -1): string {
  if (view !== "month") return addDays(date, dir * (view === "week" ? 7 : 1));
  const [y, m, d] = date.split("-").map(Number);
  const last = new Date(Date.UTC(y, m - 1 + dir + 1, 0)).getUTCDate();
  return iso(new Date(Date.UTC(y, m - 1 + dir, Math.min(d, last))));
}

const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { ...o, timeZone: "UTC" });
const long = fmt({ weekday: "long", day: "numeric", month: "long", year: "numeric" });
const month = fmt({ month: "long", year: "numeric" });
const short = fmt({ weekday: "short" });
const dayAndMonth = fmt({ day: "numeric", month: "long" });
const dayMonth = fmt({ day: "numeric", month: "short" });
const dayMonthYear = fmt({ day: "numeric", month: "short", year: "numeric" });

/** "Tuesday 12 January 2027" */
export const longDay = (day: string): string => long.format(utc(day)).replace(",", "");
/** "Tue" */
export const shortWeekday = (day: string): string => short.format(utc(day));

/** "12 to 15 January", "30 January to 3 February", or "16 January" for one day. The year is left out. */
export function formatDayRange(from: string, to: string): string {
  if (from === to) return dayAndMonth.format(utc(from));
  const start = from.slice(0, 7) === to.slice(0, 7) ? String(Number(from.slice(8))) : dayAndMonth.format(utc(from));
  return `${start} to ${dayAndMonth.format(utc(to))}`;
}

export function rangeLabel(view: CalendarView, date: string): string {
  if (view === "day") return longDay(date);
  if (view === "month") return month.format(utc(date));
  const first = weekStart(date);
  const last = addDays(first, 6);
  const start = first.slice(0, 4) === last.slice(0, 4) ? dayMonth : dayMonthYear;
  return `${start.format(utc(first))} to ${dayMonthYear.format(utc(last))}`;
}

type Params = Record<string, string | string[] | undefined>;
const ID = /^[a-f0-9]{24}$/;

/** Reads the calendar's address. Anything missing or invalid falls back, so an old or edited link still opens. */
export function parseCalendar(sp: Params, opts: { now: Date; phone: boolean }): CalendarState {
  const get = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const oneOf = <T extends string>(k: string, list: readonly T[], fallback: T): T => (list.includes(get(k) as T) ? (get(k) as T) : fallback);
  const id = (k: string) => (ID.test(get(k)) ? get(k) : "");
  return {
    view: oneOf("view", VIEWS, opts.phone ? "day" : "week"),
    date: isDay(get("date")) ? get("date") : toDateInput(opts.now),
    item: /^(class|test|plan):[a-f0-9]{24}$/.test(get("item")) ? get("item") : "",
    teacher: get("teacher") === "none" ? "none" : id("teacher"),
    course: id("course"), batch: id("batch"), subject: id("subject"),
    kind: oneOf("kind", KINDS, ""),
    status: oneOf("status", STATUSES, ""),
    mine: get("mine") === "1",
  };
}

/** The address for this calendar with some things changed. The open item is dropped unless given. */
export function calendarHref(base: string, state: CalendarState, patch: Partial<CalendarState> = {}): string {
  const s = { ...state, item: "", ...patch };
  const q = new URLSearchParams({ view: s.view, date: s.date });
  for (const k of ["teacher", "course", "batch", "subject", "kind", "status", "item"] as const) if (s[k]) q.set(k, s[k]);
  if (s.mine) q.set("mine", "1");
  return `${base}?${q}`;
}

/**
 * Where a change made from the calendar goes back to, with a message to show there; null unless `value` is exactly
 * that calendar's own address, so a form can never send someone elsewhere.
 */
export function calendarReturn(value: FormDataEntryValue | null, base: string, done: string): string | null {
  if (typeof value !== "string" || !(value === base || value.startsWith(`${base}?`))) return null;
  const q = new URLSearchParams(value.slice(base.length + 1));
  q.delete("item");
  q.set("done", done);
  return `${base}?${q}`;
}
