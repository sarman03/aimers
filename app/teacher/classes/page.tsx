import { ButtonLink } from "@/components/ui/button";
import { ClassTabs, ClassesByDay, NOTICES, type ClassTab } from "@/components/features/classes/class-views";
import { requireRole } from "@/lib/auth/session";
import { requestNow } from "@/lib/classes/status";
import { listTeacherClasses, ownClassIds } from "@/lib/classes/teacher";

export const instant = false;

const WEEK = 7 * 86_400_000;

export default async function TeacherClassesPage({ searchParams }: PageProps<"/teacher/classes">) {
  const user = await requireRole(["teacher"], "/teacher/classes");
  const sp = await searchParams;
  const tab: ClassTab = sp.view === "past" ? "past" : sp.view === "week" ? "week" : "upcoming";
  const notice = typeof sp.notice === "string" ? NOTICES[sp.notice] : undefined;
  const nowMs = requestNow();
  const [all, mine] = await Promise.all([listTeacherClasses(user.id, tab === "past" ? "past" : "upcoming", new Date(nowMs)), ownClassIds(user.id)]);
  let classes = all;
  if (tab === "week") classes = classes.filter((c) => Date.parse(c.startAt) < nowMs + WEEK);
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold">Class schedule</h1>
          <p className="mt-2 text-slate-600">Your classes and the classes of your batches. Classes you schedule need the admin&rsquo;s approval. All times are India time.</p>
        </div>
        <ButtonLink href="/teacher/classes/new">Schedule class</ButtonLink>
      </div>
      {notice && <p role="status" className="mt-6 rounded-xl border border-gold-300 bg-gold-50 p-4 text-sm font-semibold text-navy-900">{notice}</p>}
      <div className="mt-6">
        <ClassTabs base="/teacher/classes" tab={tab} />
        <ClassesByDay classes={classes} serverNow={nowMs} teacherView attendanceBase="/teacher/classes" manageIds={mine} emptyTitle={tab === "past" ? "No past classes" : "No classes scheduled"} emptyText={tab === "past" ? undefined : "Schedule a class for one of your batches, or ask the admin to."} />
      </div>
    </>
  );
}
