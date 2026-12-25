import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { removeCourse } from "../actions";
import { BatchManager } from "@/components/admin/catalog/batch-manager";
import { CourseForm } from "@/components/admin/catalog/course-form";
import { ScheduleEditor } from "@/components/exams/schedule-editor";
import { MAX_SCHEDULE_PAGES } from "@/lib/admin/catalog/series-schedule";
import { scheduleAction } from "../../test-series/actions";
import { DeleteButton } from "@/components/admin/delete-button";
import { PageHeader } from "@/components/admin/page-header";
import { listBatchesAdmin } from "@/lib/admin/catalog/batches";
import { getCourseAdmin } from "@/lib/admin/catalog/courses";
import { examCategoryOptions } from "@/lib/admin/catalog/exam-categories";
import { facultyOptions } from "@/lib/admin/catalog/faculty";
import { subjectOptions } from "@/lib/admin/catalog/subjects";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function EditCoursePage({ params }: PageProps<"/admin/courses/[id]">) {
  const { id } = await params;
  await requireRole(["admin"], `/admin/courses/${id}`);
  const course = /^[a-f0-9]{24}$/.test(id) ? await getCourseAdmin(id) : null;
  if (!course) notFound();
  const [categories, subjects, faculty, batches] = await Promise.all([examCategoryOptions(), subjectOptions(), facultyOptions(), listBatchesAdmin(id)]);
  return (
    <>
      <PageHeader
        title={course.title}
        description={course.isPublished ? "Published on the website." : "Hidden from the website."}
        action={course.isPublished ? (
          <Link href={`/courses/${course.slug}`} target="_blank" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-gold-700 underline-offset-2 hover:underline">
            View on website <ExternalLink className="h-4 w-4" aria-hidden />
          </Link>
        ) : undefined}
      />
      <CourseForm initial={course} categories={categories} subjects={subjects} faculty={faculty} />
      <BatchManager courseId={course.id} batches={batches} />
      <section aria-labelledby="schedule" className="mt-10 scroll-mt-24">
        <h2 id="schedule" className="mb-4 text-xl font-bold">Schedule</h2>
        <ScheduleEditor kind="course" action={scheduleAction} id={course.id} title={course.title} images={course.schedule.images} isPublic={course.schedule.isPublic} max={MAX_SCHEDULE_PAGES} />
      </section>
      <div className="mt-10 border-t border-navy-100 pt-6">
        <DeleteButton action={removeCourse} id={course.id} label="Delete course" confirmText={`Delete "${course.title}"? This cannot be undone.`} />
      </div>
    </>
  );
}
