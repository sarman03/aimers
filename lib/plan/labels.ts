import type { PLAN_KINDS } from "@/lib/db/models/plan-item";
import { formatDayRange } from "@/lib/calendar/range";

export type PlanKind = (typeof PLAN_KINDS)[number];
export const PLAN_LABELS: Record<PlanKind, string> = { classes: "Classes", pyq: "PYQs", test: "Test", revision: "Revision and doubts" };
/** A test over several subjects has none of its own. */
export const ALL_SUBJECTS = "All subjects";
export const planDays = (p: { fromDay: string; toDay: string }) => formatDayRange(p.fromDay, p.toDay);
