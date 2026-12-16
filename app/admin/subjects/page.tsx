import Link from "next/link";
import { Plus } from "lucide-react";
import { Flash } from "@/components/admin/flash";
import { PageHeader } from "@/components/admin/page-header";
import { Table, Td, Th } from "@/components/admin/table";
import { ButtonLink } from "@/components/ui/button";
import { listSubjectsAdmin } from "@/lib/admin/catalog/subjects";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function SubjectsPage({ searchParams }: PageProps<"/admin/subjects">) {
  await requireRole(["admin"], "/admin/subjects");
  const rows = await listSubjectsAdmin();
  return (
    <>
      <PageHeader
        title="Subjects & chapters"
        description="Subjects, and the chapters and topics inside them."
        action={<ButtonLink href="/admin/subjects/new"><Plus className="h-4 w-4" aria-hidden /> New subject</ButtonLink>}
      />
      <Flash searchParams={searchParams} />
      <Table caption="Subjects" head={<><Th>Name</Th><Th>Exam categories</Th><Th>Chapters</Th><Th>Courses</Th></>}>
        {rows.map((r) => (
          <tr key={r.id}>
            <Td><Link href={`/admin/subjects/${r.id}`} className="font-semibold underline-offset-2 hover:underline">{r.name}</Link></Td>
            <Td>{r.examCategoryNames.length ? r.examCategoryNames.join(", ") : <span className="text-slate-500">None</span>}</Td>
            <Td>{r.chapterCount}</Td>
            <Td>{r.courseCount}</Td>
          </tr>
        ))}
      </Table>
    </>
  );
}
