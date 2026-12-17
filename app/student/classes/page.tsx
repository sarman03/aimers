import { ButtonLink } from "@/components/ui/button";
import { ClassTabs, ClassesByDay, NOTICES, type ClassTab } from "@/components/features/classes/class-views";
import { requireRole } from "@/lib/auth/session";
import { studentAttendanceSummary } from "@/lib/classes/attendance";
import { activeBatchIds, listClassesForBatches, withStudentMarks } from "@/lib/classes/student";
import { requestNow } from "@/lib/classes/status";

export const instant = false;

const WEEK = 7 * 86_400_000;

export default async function StudentClassesPage({ searchParams }: PageProps<"/student/classes">) {
  const user = await requireRole(["student"], "/student/classes");
  const sp = await searchParams;
  const tab: ClassTab = sp.view === "past" ? "past" : sp.view === "week" ? "week" : "upcoming";
  const notice = typeof sp.notice === "string" ? NOTICES[sp.notice] : undefined;
  const nowMs = requestNow();
  const now = new Date(nowMs);
  const batches = await activeBatchIds(user.id, now);
  let classes = await listClassesForBatches(batches, tab === "past" ? "past" : "upcoming", now);
  if (tab === "week") classes = classes.filter((c) => Date.parse(c.startAt) < nowMs + WEEK);
  const [marked, attendance] = await Promise.all([withStudentMarks(user.id, classes), studentAttendanceSummary(user.id)]);
  classes = marked;
  return (
    <>
      <h1 className="text-3xl font-extrabold">Live classes</h1>
      <p className="mt-2 text-slate-600">Classes for your batches. The Join button opens 15 minutes before each class starts. All times are India time.</p>
      {attendance.marked > 0 && (
        <p className="mt-6 rounded-2xl bg-white p-4 text-sm text-slate-700 ring-1 ring-navy-100">
          <span className="font-semibold text-navy-900">Your attendance: {attendance.rate}%.</span>{" "}
          You attended {attendance.attended} of {attendance.marked} {attendance.marked === 1 ? "class" : "classes"} your teachers have taken attendance for
          {attendance.late > 0 ? ` (${attendance.late} late)` : ""}.
        </p>
      )}
      {notice && <p role="status" className="mt-6 rounded-xl border border-gold-300 bg-gold-50 p-4 text-sm font-semibold text-navy-900">{notice}</p>}
      <div className="mt-6">
        {batches.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-navy-200 bg-navy-50/50 px-6 py-12 text-center">
            <p className="font-display text-lg font-semibold text-navy-900">Join a course to see its live classes</p>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">Classes appear here for batches you are enrolled in.</p>
            <ButtonLink href="/courses" className="mt-6">Browse courses</ButtonLink>
          </div>
        ) : (
          <>
            <ClassTabs base="/student/classes" tab={tab} />
            <ClassesByDay
              classes={classes}
              serverNow={nowMs}
              emptyTitle={tab === "past" ? "No past classes yet" : "No classes scheduled yet"}
              emptyText={tab === "past" ? undefined : "We'll show new classes here as soon as they're scheduled."}
            />
          </>
        )}
      </div>
    </>
  );
}
