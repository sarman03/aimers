const IST_OFFSET_MS = 330 * 60 * 1000;

/** "2027-01-05" → midnight of that day in India. */
export function istDate(yyyyMmDd: string): Date {
  return new Date(`${yyyyMmDd}T00:00:00+05:30`);
}

/** "2027-05-12" → the last second of that day in India, for "until" dates. */
export function endOfIstDay(yyyyMmDd: string): Date {
  return new Date(`${yyyyMmDd}T23:59:59+05:30`);
}

/** Date → "YYYY-MM-DD" as seen in India, for <input type="date">. */
export function toDateInput(d: Date | null | undefined): string {
  if (!d) return "";
  return new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** "2027-01-10T09:30" from <input type="datetime-local"> → that moment in India. */
export function istDateTime(value: string): Date {
  return new Date(`${value}:00+05:30`);
}

/** Date → "YYYY-MM-DDTHH:mm" in India time, for <input type="datetime-local">. */
export function toDateTimeInput(d: Date | null | undefined): string {
  if (!d) return "";
  return new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(0, 16);
}

/** The start time in a "schedule class" address (from a free slot in the calendar), if it is a real, future time. */
export function startFromAddress(value: unknown, now: Date = new Date()): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const t = istDateTime(value);
  return t > now && toDateTimeInput(t) === value ? value : null;
}

/** Tomorrow at the next whole hour in India, for a new class's start time. */
export function defaultClassStart(now: Date = new Date()): string {
  const d = new Date(now.getTime() + 86_400_000);
  d.setUTCMinutes(30, 0, 0); // :30 UTC is :00 in India (UTC+5:30)
  if (d.getTime() < now.getTime() + 86_400_000) d.setTime(d.getTime() + 3_600_000);
  return toDateTimeInput(d);
}
