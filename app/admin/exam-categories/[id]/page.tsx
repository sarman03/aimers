import { notFound } from "next/navigation";
import { removeExamCategory } from "../actions";
import { ExamCategoryForm } from "@/components/admin/catalog/exam-category-form";
import { DeleteButton } from "@/components/admin/delete-button";
import { PageHeader } from "@/components/admin/page-header";
import { getExamCategoryAdmin } from "@/lib/admin/catalog/exam-categories";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function EditExamCategoryPage({ params }: PageProps<"/admin/exam-categories/[id]">) {
  const { id } = await params;
  await requireRole(["admin"], `/admin/exam-categories/${id}`);
  const row = /^[a-f0-9]{24}$/.test(id) ? await getExamCategoryAdmin(id) : null;
  if (!row) notFound();
  return (
    <>
      <PageHeader title={row.name} description={`${row.courseCount} course${row.courseCount === 1 ? "" : "s"} in this category.`} />
      <ExamCategoryForm initial={row} />
      <div className="mt-6">
        <DeleteButton action={removeExamCategory} id={row.id} label="Delete category" confirmText={`Delete "${row.name}"? This cannot be undone.`} />
      </div>
    </>
  );
}
