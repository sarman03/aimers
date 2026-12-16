import { SubjectForm } from "@/components/admin/catalog/subject-form";
import { PageHeader } from "@/components/admin/page-header";
import { examCategoryOptions } from "@/lib/admin/catalog/exam-categories";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function NewSubjectPage() {
  await requireRole(["admin"], "/admin/subjects/new");
  return (
    <>
      <PageHeader title="New subject" description="Add chapters after creating it." />
      <SubjectForm categories={await examCategoryOptions()} />
    </>
  );
}
