import { FacultyForm } from "@/components/admin/catalog/faculty-form";
import { PageHeader } from "@/components/admin/page-header";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function NewFacultyPage() {
  await requireRole(["admin"], "/admin/faculty/new");
  return (
    <>
      <PageHeader title="New faculty profile" />
      <FacultyForm />
    </>
  );
}
