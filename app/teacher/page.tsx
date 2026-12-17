import Link from "next/link";
import { BarChart3, ClipboardCheck, FileText, Library } from "lucide-react";
import { ComingSoonGrid } from "@/components/dashboard/coming-soon-grid";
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
  return (
    <>
      <h1 className="text-3xl font-extrabold">Welcome, {user.name.split(" ")[0]}</h1>
      <p className="mt-2 text-slate-600">Your batches, classes, tests and latest results.</p>

      <section aria-labelledby="my-batches" className="mt-8">
        <h2 id="my-batches" className="text-lg font-bold">My batches</h2>
        {batches.length === 0 ? (
          <p className="mt-2 text-sm text-slate-600">No batches assigned yet. The admin assigns your batches and subjects.</p>
        ) : (
          <ul className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {batches.map((b) => (
              <li key={b.id} className="rounded-2xl border border-navy-100 bg-white p-5">
                <p className="font-bold text-navy-900">{b.label}</p>
                <p className="mt-1 text-sm text-slate-600">{b.subjects.join(", ") || "No subjects set"}</p>
                <p className="mt-3 text-sm font-semibold text-navy-800">{b.activeStudents === 1 ? "1 active student" : `${b.activeStudents} active students`}</p>
                <Link href={`/teacher/reports/${b.id}`} className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-gold-700">Batch report →</Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="next-classes" className="mt-10">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id="next-classes" className="text-lg font-bold">Upcoming classes</h2>
          <Link href="/teacher/classes" className="inline-flex min-h-11 items-center text-sm font-semibold text-gold-700">Full schedule →</Link>
        </div>
        {classes.length === 0 ? (
          <p className="text-sm text-slate-600">No upcoming classes.</p>
        ) : (
          <div className="grid gap-4 lg:grid-cols-3">{classes.map((c) => <ClassCard key={c.id} c={c} serverNow={nowMs} teacherView />)}</div>
        )}
      </section>

      <StaffOverviewSections o={overview} testsBase="/teacher/tests" />

      <ComingSoonGrid
        items={[
          { title: "Study material", description: "Upload notes and papers.", icon: FileText, href: "/teacher/materials" },
          { title: "Question bank", description: "Add and organise questions.", icon: Library, href: "/teacher/questions" },
          { title: "Tests", description: "Build tests and see results.", icon: ClipboardCheck, href: "/teacher/tests" },
          { title: "Reports", description: "Batch results and who needs attention.", icon: BarChart3, href: "/teacher/reports" },
        ]}
      />
    </>
  );
}
