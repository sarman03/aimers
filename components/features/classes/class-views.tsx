import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDay } from "@/lib/format";
import { todayInIndia } from "@/lib/auth/age";
import type { ClassView } from "@/lib/classes/student";
import { cn } from "@/lib/utils";
import { ClassCard } from "./class-card";

export type ClassTab = "upcoming" | "week" | "past";

export const NOTICES: Record<string, string> = {
  early: "That class isn't open yet. You can join from 15 minutes before it starts.",
  ended: "That class has ended.",
  cancelled: "That class was cancelled.",
  forbidden: "That class is for another batch. Join links work only for batches you are enrolled in.",
  not_found: "That class no longer exists.",
};

export function ClassTabs({ base, tab }: { base: string; tab: ClassTab }) {
  const tabs: [ClassTab, string][] = [["upcoming", "Upcoming"], ["week", "Next 7 days"], ["past", "Past"]];
  return (
    <nav aria-label="Class list" className="mb-6 flex flex-wrap gap-2">
      {tabs.map(([t, label]) => (
        <Link
          key={t}
          href={t === "upcoming" ? base : `${base}?view=${t}`}
          aria-current={t === tab ? "page" : undefined}
          className={cn("inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold", t === tab ? "border-navy-900 bg-navy-900 text-white" : "border-navy-200 bg-white text-navy-900 hover:bg-navy-50")}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}

/** Classes grouped by India date, one section per day. */
export function ClassesByDay({ classes, serverNow, emptyTitle, emptyText, showJoin = true, teacherView = false, attendanceBase, manageIds }: {
  classes: ClassView[]; serverNow: number; emptyTitle: string; emptyText?: string; showJoin?: boolean; teacherView?: boolean;
  /** Staff: links each started class to `${attendanceBase}/<id>/attendance`. */
  attendanceBase?: string;
  /** A teacher's own classes, which link to `${attendanceBase}/<id>` to be rescheduled or cancelled. */
  manageIds?: string[];
}) {
  if (classes.length === 0) return <EmptyState title={emptyTitle} description={emptyText} />;
  const days = new Map<string, ClassView[]>();
  for (const c of classes) {
    const key = todayInIndia(new Date(c.startAt));
    days.set(key, [...(days.get(key) ?? []), c]);
  }
  const today = todayInIndia(new Date(serverNow));
  return (
    <div className="grid gap-8">
      {[...days.entries()].map(([day, list]) => (
        <section key={day} aria-label={formatDay(list[0].startAt)}>
          <h2 className="mb-3 text-sm font-semibold text-slate-600">
            {day === today ? "Today · " : ""}{formatDay(list[0].startAt)}
          </h2>
          <div className="grid gap-4 lg:grid-cols-2">
            {list.map((c) => <ClassCard key={c.id} c={c} serverNow={serverNow} showJoin={showJoin} teacherView={teacherView} attendanceHref={attendanceBase ? `${attendanceBase}/${c.id}/attendance` : undefined} manageHref={attendanceBase && manageIds?.includes(c.id) && c.status !== "cancelled" && c.status !== "completed" ? `${attendanceBase}/${c.id}` : undefined} />)}
          </div>
        </section>
      ))}
    </div>
  );
}
