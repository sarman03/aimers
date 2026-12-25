import { formatDate } from "./format";

/**
 * Lifetime access is stored as this far-off end date, so every "is it still in date?" check keeps working unchanged.
 * Show an end date with accessEnd() or accessUntil(), never formatDate().
 */
export const LIFETIME = new Date("9999-12-31T00:00:00.000Z");
export const isLifetime = (end: Date | string) => new Date(end).getTime() >= LIFETIME.getTime();

/** For a "Valid until" line: "12 Jan 2028" or "Lifetime access". */
export const accessEnd = (end: Date | string) => (isLifetime(end) ? "Lifetime access" : formatDate(new Date(end).toISOString()));
/** On its own: "Until 12 Jan 2028" or "Lifetime access". */
export const accessUntil = (end: Date | string) => (isLifetime(end) ? "Lifetime access" : `Until ${accessEnd(end)}`);
