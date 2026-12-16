import Link from "next/link";
import { Plus } from "lucide-react";
import { Flash } from "@/components/admin/flash";
import { PageHeader } from "@/components/admin/page-header";
import { StatusPill, Table, Td, Th } from "@/components/admin/table";
import { Avatar } from "@/components/ui/avatar";
import { ButtonLink } from "@/components/ui/button";
import { listFacultyAdmin } from "@/lib/admin/catalog/faculty";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function FacultyAdminPage({ searchParams }: PageProps<"/admin/faculty">) {
  await requireRole(["admin"], "/admin/faculty");
  const rows = await listFacultyAdmin();
  return (
    <>
      <PageHeader
        title="Faculty"
        description="Profiles shown on the About page, course pages and faculty pages."
        action={<ButtonLink href="/admin/faculty/new"><Plus className="h-4 w-4" aria-hidden /> New profile</ButtonLink>}
      />
      <Flash searchParams={searchParams} />
      <Table caption="Faculty" head={<><Th>Name</Th><Th>Title</Th><Th>Courses</Th><Th>Order</Th><Th>Status</Th></>}>
        {rows.map((f) => (
          <tr key={f.id}>
            <Td>
              <span className="flex items-center gap-3">
                <Avatar name={f.name} photo={f.photo} size={40} />
                <Link href={`/admin/faculty/${f.id}`} className="font-semibold underline-offset-2 hover:underline">{f.name}</Link>
              </span>
            </Td>
            <Td className="text-slate-600">{f.title}</Td>
            <Td>{f.courseCount}</Td>
            <Td>{f.order}</Td>
            <Td><StatusPill on={f.isPublished} /></Td>
          </tr>
        ))}
      </Table>
    </>
  );
}
