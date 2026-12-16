const MIN = 60_000;

export type DisplayStatus = "scheduled" | "rescheduled" | "live" | "completed" | "cancelled";
export type JoinWindow = "early" | "open" | "ended" | "cancelled";

/** Students may join from 15 minutes before the start until the end. */
export const JOIN_EARLY_MIN = 15;

export function classEnd(c: { startAt: Date; durationMin: number }): Date {
  return new Date(c.startAt.getTime() + c.durationMin * MIN);
}

export function displayStatus(c: { status?: string | null; startAt: Date; durationMin: number }, now = new Date()): DisplayStatus {
  if (c.status === "cancelled") return "cancelled";
  if (now >= classEnd(c) || c.status === "completed") return "completed";
  if (now >= c.startAt) return "live";
  return c.status === "rescheduled" ? "rescheduled" : "scheduled";
}

export function joinWindow(c: { status?: string | null; startAt: Date; durationMin: number }, now = new Date()): JoinWindow {
  if (c.status === "cancelled") return "cancelled";
  if (now >= classEnd(c)) return "ended";
  if (now.getTime() < c.startAt.getTime() - JOIN_EARLY_MIN * MIN) return "early";
  return "open";
}

export function joinOpensAt(c: { startAt: Date }): Date {
  return new Date(c.startAt.getTime() - JOIN_EARLY_MIN * MIN);
}

/** The request's clock, for pages that pass "now" to client components (keeps render code free of Date.now()). */
export function requestNow(): number {
  return Date.now();
}
