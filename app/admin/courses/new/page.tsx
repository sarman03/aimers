import { CourseForm } from "@/components/admin/catalog/course-form";
import { PageHeader } from "@/components/admin/page-header";
import { examCategoryOptions } from "@/lib/admin/catalog/exam-categories";
import { facultyOptions } from "@/lib/admin/catalog/faculty";
import { subjectOptions } from "@/lib/admin/catalog/subjects";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function NewCoursePage() {
  await requireRole(["admin"], "/admin/courses/new");
  const [categories, subjects, faculty] = await Promise.all([examCategoryOptions(), subjectOptions(), facultyOptions()]);
  return (
    <>
      <PageHeader title="New course" description="It stays hidden until you tick Published. Add batches after creating it." />
      <CourseForm categories={categories} subjects={subjects} faculty={faculty} />
    </>
  );
}
