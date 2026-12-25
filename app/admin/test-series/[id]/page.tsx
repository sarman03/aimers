import Link from "next/link";
import { notFound } from "next/navigation";
import { TestSeriesForm } from "@/components/admin/catalog/test-series-form";
import { DeleteButton } from "@/components/admin/delete-button";
import { PageHeader } from "@/components/admin/page-header";
import { buttonClasses } from "@/components/ui/button";
import { examCategoryOptions } from "@/lib/admin/catalog/exam-categories";
import { getTestSeriesAdmin, seriesCourseOptions } from "@/lib/admin/catalog/test-series";
import { requireRole } from "@/lib/auth/session";
import { ScheduleEditor } from "@/components/exams/schedule-editor";
import { MAX_SCHEDULE_PAGES } from "@/lib/admin/catalog/series-schedule";
import { removeTestSeriesAction, scheduleAction } from "../actions";

export const instant = false;

export default async function EditTestSeriesPage({ params }: PageProps<"/admin/test-series/[id]">) {
  const { id } = await params;
  await requireRole(["admin"], `/admin/test-series/${id}`);
  const series = await getTestSeriesAdmin(id);
  if (!series) notFound();
  const [categories, courses] = await Promise.all([examCategoryOptions(), seriesCourseOptions()]);
  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-3 text-sm text-slate-600">
        <Link href="/admin/test-series" className="font-semibold text-navy-800 underline-offset-4 hover:underline">Test series</Link> / Edit
      </nav>
      <PageHeader
        title={series.title}
        description={`${series.isPublished ? "Published." : "Hidden from the website."} ${series.published === 1 ? "1 published test" : `${series.published} published tests`}, ${series.students === 1 ? "1 student" : `${series.students} students`}.`}
        action={<Link href={`/admin/reports/${series.batchId}`} className={buttonClasses({ variant: "outline" })}>Series report</Link>}
      />
      <TestSeriesForm initial={series} categories={categories} courses={courses} />
      <section aria-labelledby="schedule" className="mt-10 scroll-mt-24">
        <h2 id="schedule" className="mb-4 text-xl font-bold">Schedule</h2>
        <ScheduleEditor action={scheduleAction} id={series.id} title={series.title} images={series.schedule.images} isPublic={series.schedule.isPublic} max={MAX_SCHEDULE_PAGES} />
      </section>
      <div className="mt-10 border-t border-navy-100 pt-6">
        <DeleteButton action={removeTestSeriesAction} id={series.id} label="Delete test series" confirmText={`Delete "${series.title}"? This cannot be undone.`} />
      </div>
    </>
  );
}
