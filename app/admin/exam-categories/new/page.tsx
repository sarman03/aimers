import { ExamCategoryForm } from "@/components/admin/catalog/exam-category-form";
import { PageHeader } from "@/components/admin/page-header";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function NewExamCategoryPage() {
  await requireRole(["admin"], "/admin/exam-categories/new");
  return (
    <>
      <PageHeader title="New exam category" />
      <ExamCategoryForm />
    </>
  );
}
