const IST_OFFSET_MS = 330 * 60 * 1000;

/** "2027-01-05" → midnight of that day in India. */
export function istDate(yyyyMmDd: string): Date {
  return new Date(`${yyyyMmDd}T00:00:00+05:30`);
}

/** Date → "YYYY-MM-DD" as seen in India, for <input type="date">. */
export function toDateInput(d: Date | null | undefined): string {
  if (!d) return "";
  return new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}
