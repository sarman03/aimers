import Link from "next/link";
import { Plus } from "lucide-react";
import { Flash } from "@/components/admin/flash";
import { PageHeader } from "@/components/admin/page-header";
import { StatusPill, Table, Td, Th } from "@/components/admin/table";
import { ButtonLink } from "@/components/ui/button";
import { listFaqsAdmin } from "@/lib/admin/content/faqs";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function FaqsAdminPage({ searchParams }: PageProps<"/admin/website/faqs">) {
  await requireRole(["admin"], "/admin/website/faqs");
  const rows = await listFaqsAdmin();
  return (
    <>
      <PageHeader
        title="FAQs"
        description="Shown on the FAQ page, grouped by category."
        action={<ButtonLink href="/admin/website/faqs/new"><Plus className="h-4 w-4" aria-hidden /> Add FAQ</ButtonLink>}
      />
      <Flash searchParams={searchParams} />
      <Table caption="FAQs" head={<><Th>Question</Th><Th>Category</Th><Th>Order</Th><Th>Status</Th></>}>
        {rows.map((f) => (
          <tr key={f.id}>
            <Td><Link href={`/admin/website/faqs/${f.id}`} className="font-semibold underline-offset-2 hover:underline">{f.question}</Link></Td>
            <Td className="text-slate-600">{f.category}</Td>
            <Td>{f.order}</Td>
            <Td><StatusPill on={f.isPublished} /></Td>
          </tr>
        ))}
      </Table>
    </>
  );
}
