import Link from "next/link";
import { Plus } from "lucide-react";
import { Flash } from "@/components/admin/flash";
import { PageHeader } from "@/components/admin/page-header";
import { StatusPill, Table, Td, Th } from "@/components/admin/table";
import { ButtonLink } from "@/components/ui/button";
import { listExamCategoriesAdmin } from "@/lib/admin/catalog/exam-categories";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function ExamCategoriesPage({ searchParams }: PageProps<"/admin/exam-categories">) {
  await requireRole(["admin"], "/admin/exam-categories");
  const rows = await listExamCategoriesAdmin();
  return (
    <>
      <PageHeader
        title="Exam categories"
        description="The exam groups students choose from, such as PAU CET and PPMET."
        action={<ButtonLink href="/admin/exam-categories/new"><Plus className="h-4 w-4" aria-hidden /> New category</ButtonLink>}
      />
      <Flash searchParams={searchParams} />
      <Table caption="Exam categories" head={<><Th>Name</Th><Th>Slug</Th><Th>Courses</Th><Th>Order</Th><Th>Status</Th></>}>
        {rows.map((r) => (
          <tr key={r.id}>
            <Td><Link href={`/admin/exam-categories/${r.id}`} className="font-semibold text-navy-900 underline-offset-2 hover:underline">{r.name}</Link></Td>
            <Td className="text-slate-600">{r.slug}</Td>
            <Td>{r.courseCount}</Td>
            <Td>{r.order}</Td>
            <Td><StatusPill on={r.isPublished} /></Td>
          </tr>
        ))}
      </Table>
    </>
  );
}
