import Link from "next/link";
import { Plus } from "lucide-react";
import { Flash } from "@/components/admin/flash";
import { PageHeader } from "@/components/admin/page-header";
import { StatusPill, Table, Td, Th } from "@/components/admin/table";
import { FREE_RESOURCE_LABELS } from "@/components/features/public/free-resource-card";
import { ButtonLink } from "@/components/ui/button";
import { listFreeResourcesAdmin } from "@/lib/admin/content/free-resources";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function FreeResourcesAdminPage({ searchParams }: PageProps<"/admin/website/free-resources">) {
  await requireRole(["admin"], "/admin/website/free-resources");
  const rows = await listFreeResourcesAdmin();
  return (
    <>
      <PageHeader
        title="Free resources"
        description="Shown on the Free resources page and the homepage; sample tests also appear on Test series."
        action={<ButtonLink href="/admin/website/free-resources/new"><Plus className="h-4 w-4" aria-hidden /> Add resource</ButtonLink>}
      />
      <Flash searchParams={searchParams} />
      <Table caption="Free resources" head={<><Th>Title</Th><Th>Type</Th><Th>Order</Th><Th>Status</Th></>}>
        {rows.map((r) => (
          <tr key={r.id}>
            <Td><Link href={`/admin/website/free-resources/${r.id}`} className="font-semibold underline-offset-2 hover:underline">{r.title}</Link></Td>
            <Td className="text-slate-600">{FREE_RESOURCE_LABELS[r.type]}</Td>
            <Td>{r.order}</Td>
            <Td><StatusPill on={r.isPublished} /></Td>
          </tr>
        ))}
      </Table>
    </>
  );
}
