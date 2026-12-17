import Link from "next/link";
import { ArrowRight, Users } from "lucide-react";
import { SectionHead } from "@/components/dashboard/section-head";
import { WelcomePanel } from "@/components/dashboard/welcome-panel";
import { formatDay, formatTime } from "@/lib/format";
import { ClassCard } from "@/components/features/classes/class-card";
import { requireRole } from "@/lib/auth/session";
import { requestNow } from "@/lib/classes/status";
import { listTeacherClasses, teacherBatches } from "@/lib/classes/teacher";
import { StaffOverviewSections } from "@/components/reports/staff-overview";
import { staffOverview } from "@/lib/reports/overview";

// The page reads the session to guard the route; see the layout.
export const instant = false;

export default async function TeacherHome() {
  const user = await requireRole(["teacher"], "/teacher");
  const nowMs = requestNow();
  const [batches, classes, overview] = await Promise.all([
    teacherBatches(user.id),
    listTeacherClasses(user.id, "upcoming", new Date(nowMs), 3),
    staffOverview({ id: user.id, role: user.role }, new Date(nowMs)),
  ]);
  const students = batches.reduce((n, b) => n + b.activeStudents, 0);
  const next = classes[0];
  return (
    <>
      <WelcomePanel
        title={`Welcome, ${user.name.split(" ")[0]}`}
        text="Your batches, classes, tests and latest results."
        stats={[
          { label: batches.length === 1 ? "Batch" : "Batches", value: batches.length },
          { label: students === 1 ? "Active student" : "Active students", value: students },
          { label: "Next class", value: next ? formatTime(next.startAt) : "None", hint: next ? formatDay(next.startAt) : undefined },
          { label: overview.published === 1 ? "Published test" : "Published tests", value: overview.published },
        ]}
      />

      <section aria-labelledby="my-batches" className="mt-10">
        <SectionHead id="my-batches" title="My batches" />
        {batches.length === 0 ? (
          <p className="rounded-[20px] border border-dashed border-navy-200 bg-white p-6 text-[15px] text-slate-600">No batches assigned yet. The admin assigns your batches and subjects.</p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {batches.map((b) => (
              <li key={b.id} className="flex flex-col rounded-[20px] border border-navy-100 bg-white p-5">
                <p className="font-display text-lg font-bold leading-snug text-navy-900">{b.label}</p>
                <p className="mt-1 text-sm text-slate-600">{b.subjects.join(", ") || "No subjects set"}</p>
                <p className="mt-4 flex items-center gap-2 text-sm font-semibold text-navy-800">
                  <Users aria-hidden className="h-4 w-4 text-gold-700" />
                  {b.activeStudents === 1 ? "1 active student" : `${b.activeStudents} active students`}
                </p>
                <Link href={`/teacher/reports/${b.id}`} className="mt-auto inline-flex min-h-11 items-center gap-1 pt-2 text-sm font-semibold text-gold-700 underline-offset-4 hover:underline">
                  Batch report <ArrowRight aria-hidden className="h-4 w-4" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="next-classes" className="mt-10">
        <SectionHead id="next-classes" title="Upcoming classes" href="/teacher/classes" linkLabel="Full schedule" />
        {classes.length === 0 ? (
          <p className="rounded-[20px] border border-dashed border-navy-200 bg-white p-6 text-[15px] text-slate-600">No upcoming classes.</p>
        ) : (
          <div className="grid gap-4 lg:grid-cols-3">{classes.map((c) => <ClassCard key={c.id} c={c} serverNow={nowMs} teacherView />)}</div>
        )}
      </section>

      <StaffOverviewSections o={overview} testsBase="/teacher/tests" />
    </>
  );
}
