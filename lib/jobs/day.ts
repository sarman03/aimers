const IST_OFFSET_MS = 330 * 60_000;

/** The India-time calendar day of `now`, as YYYY-MM-DD. */
export function indiaDay(now: Date): string {
  return new Date(now.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** Midnight India time at the start of `now`'s India day. */
export function startOfIndiaDay(now: Date): Date {
  return new Date(Date.parse(`${indiaDay(now)}T00:00:00Z`) - IST_OFFSET_MS);
}

/** The day `n` days before `day` (YYYY-MM-DD). */
export function daysBefore(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
}
