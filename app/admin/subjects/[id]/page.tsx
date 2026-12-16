import { notFound } from "next/navigation";
import { removeSubject } from "../actions";
import { ChapterManager } from "@/components/admin/catalog/chapter-manager";
import { SubjectForm } from "@/components/admin/catalog/subject-form";
import { DeleteButton } from "@/components/admin/delete-button";
import { Flash } from "@/components/admin/flash";
import { PageHeader } from "@/components/admin/page-header";
import { listChapterTree } from "@/lib/admin/catalog/chapters";
import { examCategoryOptions } from "@/lib/admin/catalog/exam-categories";
import { getSubjectAdmin } from "@/lib/admin/catalog/subjects";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function EditSubjectPage({ params, searchParams }: PageProps<"/admin/subjects/[id]">) {
  const { id } = await params;
  await requireRole(["admin"], `/admin/subjects/${id}`);
  const subject = /^[a-f0-9]{24}$/.test(id) ? await getSubjectAdmin(id) : null;
  if (!subject) notFound();
  const [categories, tree] = await Promise.all([examCategoryOptions(), listChapterTree(id)]);
  return (
    <>
      <PageHeader title={subject.name} description={`Used by ${subject.courseCount} course${subject.courseCount === 1 ? "" : "s"}.`} />
      <Flash searchParams={searchParams} />
      <SubjectForm initial={subject} categories={categories} />
      <ChapterManager subjectId={id} tree={tree} />
      <div className="mt-10 border-t border-navy-100 pt-6">
        <DeleteButton action={removeSubject} id={id} label="Delete subject" confirmText={`Delete "${subject.name}" with all its chapters and topics? This cannot be undone.`} />
      </div>
    </>
  );
}
