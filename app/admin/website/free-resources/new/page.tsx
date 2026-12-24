import { FreeResourceForm } from "@/components/admin/content/free-resource-form";
import { PageHeader } from "@/components/admin/page-header";
import { examOptions } from "@/lib/admin/content/free-resources";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function NewFreeResourcePage() {
  await requireRole(["admin"], "/admin/website/free-resources/new");
  return (
    <>
      <PageHeader title="Add free resource" />
      <FreeResourceForm exams={await examOptions()} />
    </>
  );
}
