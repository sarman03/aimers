import { notFound } from "next/navigation";
import { removeFreeResource } from "../actions";
import { FreeResourceForm } from "@/components/admin/content/free-resource-form";
import { DeleteButton } from "@/components/admin/delete-button";
import { PageHeader } from "@/components/admin/page-header";
import { examOptions, getFreeResourceAdmin } from "@/lib/admin/content/free-resources";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function EditFreeResourcePage({ params }: PageProps<"/admin/website/free-resources/[id]">) {
  const { id } = await params;
  await requireRole(["admin"], `/admin/website/free-resources/${id}`);
  const r = /^[a-f0-9]{24}$/.test(id) ? await getFreeResourceAdmin(id) : null;
  if (!r) notFound();
  return (
    <>
      <PageHeader title={r.title} />
      <FreeResourceForm initial={r} exams={await examOptions()} />
      <div className="mt-6">
        <DeleteButton action={removeFreeResource} id={r.id} label="Delete resource" confirmText={`Delete "${r.title}"?`} />
      </div>
    </>
  );
}
