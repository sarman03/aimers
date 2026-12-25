import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/admin/page-header";
import { ScheduleEditor } from "@/components/exams/schedule-editor";
import { MAX_SCHEDULE_PAGES } from "@/lib/admin/catalog/series-schedule";
import { listTestSeriesForStaff } from "@/lib/admin/catalog/test-series";
import { requireRole } from "@/lib/auth/session";
import { scheduleAction } from "../actions";

export const instant = false;

export default async function TeacherSeriesPage({ params }: PageProps<"/teacher/test-series/[id]">) {
  const { id } = await params;
  const user = await requireRole(["teacher"], `/teacher/test-series/${id}`);
  const series = (await listTestSeriesForStaff({ id: user.id, role: user.role })).find((s) => s.id === id);
  if (!series) notFound();
  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-3 text-sm text-slate-600">
        <Link href="/teacher/test-series" className="font-semibold text-navy-800 underline-offset-4 hover:underline">Test series</Link> / Schedule
      </nav>
      <PageHeader title={`${series.title} schedule`} description="Students who have this series see it on their dashboard." />
      <ScheduleEditor action={scheduleAction} id={series.id} title={series.title} images={series.schedule.images} isPublic={series.schedule.isPublic} max={MAX_SCHEDULE_PAGES} />
    </>
  );
}
