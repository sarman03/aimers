import { ClassTabs, ClassesByDay, NOTICES, type ClassTab } from "@/components/features/classes/class-views";
import { requireRole } from "@/lib/auth/session";
import { requestNow } from "@/lib/classes/status";
import { listTeacherClasses } from "@/lib/classes/teacher";

export const instant = false;

const WEEK = 7 * 86_400_000;

export default async function TeacherClassesPage({ searchParams }: PageProps<"/teacher/classes">) {
  const user = await requireRole(["teacher"], "/teacher/classes");
  const sp = await searchParams;
  const tab: ClassTab = sp.view === "past" ? "past" : sp.view === "week" ? "week" : "upcoming";
  const notice = typeof sp.notice === "string" ? NOTICES[sp.notice] : undefined;
  const nowMs = requestNow();
  let classes = await listTeacherClasses(user.id, tab === "past" ? "past" : "upcoming", new Date(nowMs));
  if (tab === "week") classes = classes.filter((c) => Date.parse(c.startAt) < nowMs + WEEK);
  return (
    <>
      <h1 className="text-3xl font-extrabold">Class schedule</h1>
      <p className="mt-2 text-slate-600">Your classes and the classes of your batches. The admin schedules and changes classes. All times are India time.</p>
      {notice && <p role="status" className="mt-6 rounded-xl border border-gold-300 bg-gold-50 p-4 text-sm font-semibold text-navy-900">{notice}</p>}
      <div className="mt-6">
        <ClassTabs base="/teacher/classes" tab={tab} />
        <ClassesByDay classes={classes} serverNow={nowMs} teacherView attendanceBase="/teacher/classes" emptyTitle={tab === "past" ? "No past classes" : "No classes scheduled"} emptyText={tab === "past" ? undefined : "Ask the admin to schedule your classes."} />
      </div>
    </>
  );
}
