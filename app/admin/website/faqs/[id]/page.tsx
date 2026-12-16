import { notFound } from "next/navigation";
import { removeFaq } from "../actions";
import { FaqForm } from "@/components/admin/content/faq-form";
import { DeleteButton } from "@/components/admin/delete-button";
import { PageHeader } from "@/components/admin/page-header";
import { getFaqAdmin } from "@/lib/admin/content/faqs";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function EditFaqPage({ params }: PageProps<"/admin/website/faqs/[id]">) {
  const { id } = await params;
  await requireRole(["admin"], `/admin/website/faqs/${id}`);
  const f = /^[a-f0-9]{24}$/.test(id) ? await getFaqAdmin(id) : null;
  if (!f) notFound();
  return (
    <>
      <PageHeader title="Edit FAQ" description={f.question} />
      <FaqForm initial={f} />
      <div className="mt-6">
        <DeleteButton action={removeFaq} id={f.id} label="Delete FAQ" confirmText="Delete this FAQ?" />
      </div>
    </>
  );
}
