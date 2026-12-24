import { istDateTime, toDateTimeInput } from "@/lib/admin/dates";
import { addDays, isDay } from "@/lib/calendar/range";
import { formatDateTime, formatTime } from "@/lib/format";

/** Safe to use in the browser: the class form previews its repeat with the same functions that create the classes. */
export const WEEKDAYS = [
  { value: "1", label: "Monday" }, { value: "2", label: "Tuesday" }, { value: "3", label: "Wednesday" }, { value: "4", label: "Thursday" },
  { value: "5", label: "Friday" }, { value: "6", label: "Saturday" }, { value: "0", label: "Sunday" },
] as const;
export const REPEAT_MAX_DAYS = 184; // about 6 months

export const weekdayOf = (day: string): string => String(new Date(`${day}T00:00:00Z`).getUTCDay());

/** The last day a repeat starting on this day may run to. */
export const lastRepeatDay = (startDay: string): string => addDays(startDay, REPEAT_MAX_DAYS);

/**
 * Every start time ("YYYY-MM-DDTHH:mm", India) on the chosen weekdays from the first class's day to `until`, both
 * included. If the first day isn't one of the weekdays, the classes begin on the next day that is.
 */
export function repeatStarts(startAt: string, days: string[], until: string): string[] {
  const [first, time] = startAt.split("T");
  if (!isDay(first) || !time || !isDay(until)) return [];
  const end = until < lastRepeatDay(first) ? until : lastRepeatDay(first);
  const out: string[] = [];
  for (let day = first; day <= end; day = addDays(day, 1)) if (days.includes(weekdayOf(day))) out.push(`${day}T${time}`);
  return out;
}

const list = (words: string[]) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`);
const date = (d: Date) => formatDateTime(d.toISOString()).split(",")[0];

/** "Every Monday and Wednesday, 5:00 pm, 18 Jan 2027 to 31 Mar 2027 (22 classes)"; without the days or time if they vary too much. */
export function describeSchedule(starts: Date[]): string {
  if (starts.length === 0) return "";
  const sorted = [...starts].sort((a, b) => a.getTime() - b.getTime());
  if (sorted.length === 1) return formatDateTime(sorted[0].toISOString());
  const local = sorted.map(toDateTimeInput);
  const used = new Set(local.map((s) => weekdayOf(s.slice(0, 10))));
  const names = WEEKDAYS.filter((d) => used.has(d.value)).map((d) => d.label);
  const sameTime = new Set(local.map((s) => s.slice(11))).size === 1;
  const when = [names.length === 7 ? "Every day" : `Every ${list(names)}`, sameTime ? formatTime(sorted[0].toISOString()) : "different times"].join(", ");
  return `${when}, ${date(sorted[0])} to ${date(sorted[sorted.length - 1])} (${sorted.length} classes)`;
}

/** Moves a class with its series: by as many days as the changed class moved, to the changed class's new time of day. */
export function movedStart(start: Date, from: Date, to: string): Date {
  const day = (d: string) => Date.parse(`${d.slice(0, 10)}T00:00:00Z`);
  const shift = Math.round((day(to) - day(toDateTimeInput(from))) / 86_400_000);
  return istDateTime(`${addDays(toDateTimeInput(start).slice(0, 10), shift)}T${to.slice(11)}`);
}
