import { FaqForm } from "@/components/admin/content/faq-form";
import { PageHeader } from "@/components/admin/page-header";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function NewFaqPage() {
  await requireRole(["admin"], "/admin/website/faqs/new");
  return (
    <>
      <PageHeader title="Add FAQ" />
      <FaqForm />
    </>
  );
}
