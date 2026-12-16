import { notFound } from "next/navigation";
import { removeFaculty } from "../actions";
import { FacultyForm } from "@/components/admin/catalog/faculty-form";
import { DeleteButton } from "@/components/admin/delete-button";
import { PageHeader } from "@/components/admin/page-header";
import { getFacultyAdmin } from "@/lib/admin/catalog/faculty";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function EditFacultyPage({ params }: PageProps<"/admin/faculty/[id]">) {
  const { id } = await params;
  await requireRole(["admin"], `/admin/faculty/${id}`);
  const f = /^[a-f0-9]{24}$/.test(id) ? await getFacultyAdmin(id) : null;
  if (!f) notFound();
  return (
    <>
      <PageHeader title={f.name} description={`Teaches on ${f.courseCount} course${f.courseCount === 1 ? "" : "s"}.`} />
      <FacultyForm initial={f} />
      <div className="mt-6">
        <DeleteButton action={removeFaculty} id={f.id} label="Delete profile" confirmText={`Delete "${f.name}"? They will be removed from every course.`} />
      </div>
    </>
  );
}
