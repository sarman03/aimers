import Link from "next/link";
import { notFound } from "next/navigation";
import { SeriesScheduleView } from "@/components/exams/series-schedule";
import { StudentTestGroups } from "@/components/exams/student-test-groups";
import { ScheduleView } from "@/components/plan/schedule-view";
import { studentSchedule } from "@/lib/content/schedule";
import { requireRole } from "@/lib/auth/session";
import { requestNow } from "@/lib/classes/status";
import { listMySeries } from "@/lib/exams/my-series";
import { listStudentTests } from "@/lib/exams/views";
import { accessEnd } from "@/lib/access-end";

export const instant = false;

export default async function MySeriesPage({ params }: PageProps<"/student/test-series/[id]">) {
  const { id } = await params;
  const user = await requireRole(["student"], `/student/test-series/${id}`);
  const now = new Date(requestNow());
  const series = (await listMySeries(user.id, now)).find((s) => s.id === id);
  if (!series) notFound();
  const tests = (await listStudentTests(user.id, now)).filter((t) => t.batches.includes(series.batchId));
  const schedule = await studentSchedule({ course: series.id, batch: series.batchId, isSeries: true });
  return (
    <>
      <nav aria-label="Breadcrumb" className="text-sm text-slate-600">
        <Link href="/student/courses" className="font-semibold text-navy-800 underline-offset-4 hover:underline">My courses</Link> / {series.title}
      </nav>
      <h1 className="mt-3 text-3xl font-extrabold">{series.title}</h1>
      <dl className="mt-6 grid gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:grid-cols-3">
        <div><dt className="text-sm text-slate-600">You have</dt><dd className="font-semibold text-navy-900">Test series: its tests, results and analysis</dd></div>
        {series.includedIn && <div><dt className="text-sm text-slate-600">Included in</dt><dd className="font-semibold text-navy-900">{series.includedIn}</dd></div>}
        <div><dt className="text-sm text-slate-600">Valid until</dt><dd className="font-semibold text-navy-900">{accessEnd(series.validUntil)}</dd></div>
      </dl>
      {(schedule.entries.length > 0 || series.schedule.images.length > 0) && (
        <section aria-labelledby="schedule" className="mt-10 max-w-4xl">
          <h2 id="schedule" className="mb-3 text-xl font-bold">Schedule</h2>
          {schedule.entries.length > 0 && <ScheduleView schedule={schedule} />}
          {series.schedule.images.length > 0 && <div className="mt-6"><SeriesScheduleView title={series.title} schedule={series.schedule} /></div>}
        </section>
      )}
      <section aria-labelledby="tests" className="mt-10">
        <h2 id="tests" className="text-xl font-bold">Tests</h2>
        {tests.length === 0 ? <p className="mt-2 text-slate-600">Tests are being added. They appear here by themselves.</p> : <StudentTestGroups rows={tests} id="tests" level={3} />}
      </section>
    </>
  );
}
