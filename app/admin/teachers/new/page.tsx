import { PageHeader } from "@/components/admin/page-header";
import { TeacherForm } from "@/components/admin/teachers/teacher-form";
import { facultyOptions } from "@/lib/admin/teachers/teachers";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function NewTeacherPage() {
  await requireRole(["admin"], "/admin/teachers/new");
  return (
    <>
      <PageHeader title="New teacher" description="Creates a login. The teacher signs in at /login with a code sent to their email." />
      <TeacherForm faculty={await facultyOptions()} />
    </>
  );
}
