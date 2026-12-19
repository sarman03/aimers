import Link from "next/link";
import { Plus } from "lucide-react";
import { Flash } from "@/components/admin/flash";
import { PageHeader } from "@/components/admin/page-header";
import { StatusPill, Table, Td, Th } from "@/components/admin/table";
import { Avatar } from "@/components/ui/avatar";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { listTeacherPeople } from "@/lib/admin/teachers/teachers";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

const none = (text: string) => <span className="text-slate-500">{text}</span>;

export default async function TeachersPage({ searchParams }: PageProps<"/admin/teachers">) {
  await requireRole(["admin"], "/admin/teachers");
  const teachers = await listTeacherPeople();
  return (
    <>
      <PageHeader
        title="Teachers"
        description="Photos and profiles shown on the website, teacher logins and the batches they teach."
        action={<ButtonLink href="/admin/teachers/new"><Plus className="h-4 w-4" aria-hidden /> New teacher</ButtonLink>}
      />
      <Flash searchParams={searchParams} />
      {teachers.length === 0 ? (
        <EmptyState title="No teachers yet" description="Add a teacher with their photo and details. You can give them a login at the same time or later." />
      ) : (
        <Table caption="Teachers" head={<><Th>Name</Th><Th>Courses</Th><Th>Batches</Th><Th>Website</Th><Th>Login</Th><Th><span className="sr-only">Edit</span></Th></>}>
          {teachers.map(({ id, name, profile, login }) => (
            <tr key={id}>
              <Td>
                <span className="flex items-center gap-3">
                  <Avatar name={name} photo={profile?.photo ?? null} size={40} />
                  <span>
                    <Link href={`/admin/teachers/${id}`} className="font-semibold text-navy-900 underline-offset-4 hover:underline">{name}</Link>
                    <span className="block text-xs text-slate-600 [overflow-wrap:anywhere]">{profile?.title || login?.email}</span>
                  </span>
                </span>
              </Td>
              <Td>{profile?.courseCount ?? 0}</Td>
              <Td>{login?.assignments.length ? login.assignments.map((a) => a.batch).join(", ") : none("None")}</Td>
              <Td>{profile ? <StatusPill on={profile.isPublished} onLabel="Shown" offLabel="Hidden" /> : none("No profile")}</Td>
              <Td>{login ? <StatusPill on={login.status !== "suspended"} onLabel="Active" offLabel="Suspended" /> : none("No login")}</Td>
              <Td><ButtonLink href={`/admin/teachers/${id}`} variant="outline" size="sm" aria-label={`Edit ${name}`}>Edit</ButtonLink></Td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}
