"use client";

import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import type { CalendarOptions, Option } from "@/lib/calendar/items";
import { calendarHref, type CalendarState } from "@/lib/calendar/range";
import type { Role } from "@/lib/auth/roles";
import { useReady } from "@/lib/ui/use-ready";
import { cn } from "@/lib/utils";

const KIND: Option[] = [{ value: "class", label: "Classes only" }, { value: "test", label: "Tests only" }, { value: "plan", label: "Study plan only" }];
const STATUS: Option[] = [
  { value: "pending", label: "Waiting for approval" }, { value: "scheduled", label: "Scheduled" }, { value: "cancelled", label: "Cancelled" }, { value: "all", label: "All, even declined" },
];
const CLEAR = { teacher: "", course: "", batch: "", subject: "", kind: "", status: "", mine: false } as const;

/** Each choice reloads the calendar at an address that holds it, so a filtered view can be bookmarked. */
export function CalendarFilterBar({ role, base, state: loaded, options }: { role: Role; base: string; state: CalendarState; options: CalendarOptions }) {
  const router = useRouter();
  const ready = useReady();
  const [pending, start] = useTransition();
  // Choices show at once and add up, so a second one made before the first has loaded doesn't undo it.
  const [state, choose] = useOptimistic(loaded, (now, patch: Partial<CalendarState>) => ({ ...now, ...patch }));
  const go = (patch: Partial<CalendarState>) =>
    start(() => {
      choose(patch);
      router.push(calendarHref(base, state, patch), { scroll: false });
    });
  const select = (name: "teacher" | "course" | "batch" | "subject" | "kind" | "status", label: string, any: string, list: Option[]) => (
    <label key={name} className="min-w-0 text-xs font-semibold text-slate-600">
      {label}
      <select
        value={state[name]}
        disabled={!ready}
        onChange={(e) => go({ [name]: e.target.value } as Partial<CalendarState>)}
        className={cn("mt-1 block h-11 w-full min-w-0 rounded-lg border bg-white px-2.5 text-sm font-medium text-navy-900", state[name] ? "border-navy-900" : "border-navy-200")}
      >
        <option value="">{any}</option>
        {list.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
  const active = state.mine || (["teacher", "course", "batch", "subject", "kind", "status"] as const).some((k) => state[k]);
  return (
    <form aria-label="Filter the calendar" aria-busy={pending} onSubmit={(e) => e.preventDefault()} className={cn("mt-4 flex flex-wrap items-end gap-3 transition-opacity", pending && "opacity-60")}>
      <div className={cn("grid min-w-0 flex-1 grid-cols-2 gap-3", role === "admin" ? "md:grid-cols-3 xl:grid-cols-6" : "sm:max-w-md")}>
        {role === "admin" && select("teacher", "Teacher", "All teachers", [...options.teachers, { value: "none", label: "No teacher set" }])}
        {role === "admin" && select("course", "Course", "All courses", options.courses)}
        {role !== "student" && select("batch", "Batch", "All batches", options.batches)}
        {role === "admin" && select("subject", "Subject", "All subjects", options.subjects)}
        {select("kind", "Show", "Everything", KIND)}
        {role === "admin" && select("status", "Status", "Not declined", STATUS)}
      </div>
      {role === "teacher" && (
        <label className="flex min-h-11 items-center gap-2 text-sm font-semibold text-navy-900">
          <input type="checkbox" disabled={!ready} checked={state.mine} onChange={(e) => go({ mine: e.target.checked })} className="h-5 w-5 accent-navy-900" /> Only mine
        </label>
      )}
      {active && <button type="button" disabled={!ready} onClick={() => go(CLEAR)} className="min-h-11 rounded-lg px-3 text-sm font-semibold text-navy-800 underline underline-offset-4 hover:bg-navy-50">Clear filters</button>}
    </form>
  );
}
