import Link from "next/link";
import { PageHeader } from "@/components/admin/page-header";
import { StatusPill, Table, Td, Th } from "@/components/admin/table";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { listTeachersAdmin } from "@/lib/admin/teachers/teachers";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function TeachersPage() {
  await requireRole(["admin"], "/admin/teachers");
  const teachers = await listTeachersAdmin();
  return (
    <>
      <PageHeader title="Teachers" description="Teacher logins, their faculty profile and the batches they teach." action={<ButtonLink href="/admin/teachers/new">New teacher</ButtonLink>} />
      {teachers.length === 0 ? (
        <EmptyState title="No teachers yet" description="Create a login for each teacher, then assign their batches and subjects." />
      ) : (
        <Table caption="Teachers" head={<><Th>Name</Th><Th>Faculty profile</Th><Th>Batches</Th><Th>Login</Th></>}>
          {teachers.map((t) => (
            <tr key={t.id}>
              <Td>
                <Link href={`/admin/teachers/${t.id}`} className="font-semibold text-navy-900 underline-offset-4 hover:underline">{t.name}</Link>
                <span className="block text-xs text-slate-600 [overflow-wrap:anywhere]">{t.email}</span>
              </Td>
              <Td>{t.faculty?.name ?? <span className="text-slate-500">Not linked</span>}</Td>
              <Td>{t.assignments.length === 0 ? <span className="text-slate-500">None</span> : t.assignments.map((a) => a.batch).join(", ")}</Td>
              <Td><StatusPill on={t.status !== "suspended"} onLabel="Active" offLabel="Suspended" /></Td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}
