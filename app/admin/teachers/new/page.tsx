import { PageHeader } from "@/components/admin/page-header";
import { TeacherForm } from "@/components/admin/teachers/teacher-form";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function NewTeacherPage() {
  await requireRole(["admin"], "/admin/teachers/new");
  return (
    <>
      <PageHeader title="New teacher" description="Add their photo and details for the website. Add a login email too if they should use the teacher dashboard." />
      <TeacherForm />
    </>
  );
}
