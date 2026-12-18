import Link from "next/link";
import { Plus } from "lucide-react";
import { Flash } from "@/components/admin/flash";
import { PageHeader } from "@/components/admin/page-header";
import { StatusPill, Table, Td, Th } from "@/components/admin/table";
import { ButtonLink } from "@/components/ui/button";
import { listCoursesAdmin } from "@/lib/admin/catalog/courses";
import { requireRole } from "@/lib/auth/session";
import { formatINR } from "@/lib/format";

export const instant = false;

export default async function CoursesAdminPage({ searchParams }: PageProps<"/admin/courses">) {
  await requireRole(["admin"], "/admin/courses");
  const rows = await listCoursesAdmin();
  return (
    <>
      <PageHeader
        title="Courses & batches"
        description="Prices are for your records and are not shown on the website. Students enrol through WhatsApp."
        action={<ButtonLink href="/admin/courses/new"><Plus className="h-4 w-4" aria-hidden /> New course</ButtonLink>}
      />
      <Flash searchParams={searchParams} />
      <Table caption="Courses" head={<><Th>Course</Th><Th>Exam</Th><Th>Price</Th><Th>Batches</Th><Th>Status</Th></>}>
        {rows.map((c) => (
          <tr key={c.id}>
            <Td><Link href={`/admin/courses/${c.id}`} className="font-semibold underline-offset-2 hover:underline">{c.title}</Link></Td>
            <Td className="text-slate-600">{c.examCategoryName}</Td>
            <Td>{c.isFree ? "Free" : formatINR(c.price)}</Td>
            <Td>{c.batchCount}</Td>
            <Td><StatusPill on={c.isPublished} /></Td>
          </tr>
        ))}
      </Table>
    </>
  );
}
