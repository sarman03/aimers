import Link from "next/link";
import { Search } from "lucide-react";
import { inputClass } from "@/components/admin/fields";
import { PageHeader } from "@/components/admin/page-header";
import { StatusPill, Table, Td, Th } from "@/components/admin/table";
import { ButtonLink, buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { listStudentsAdmin } from "@/lib/admin/students/students";
import { requireRole } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export const instant = false;

export default async function StudentsPage({ searchParams }: PageProps<"/admin/students">) {
  await requireRole(["admin"], "/admin/students");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 100) : "";
  const page = Number(sp.page ?? 1) || 1;
  const { rows, total, pageSize } = await listStudentsAdmin({ q, page });
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const href = (p: number) => `/admin/students?${new URLSearchParams({ ...(q && { q }), ...(p > 1 && { page: String(p) }) })}`;
  return (
    <>
      <PageHeader
        title="Students"
        description="Registered students, their courses and account status."
        action={<ButtonLink href="/admin/payments/new">Record offline payment</ButtonLink>}
      />
      <form role="search" action="/admin/students" className="mb-6 flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-sm font-semibold text-navy-900">
          Search
          <input name="q" defaultValue={q} placeholder="Name, email, mobile or city" className={cn(inputClass, "w-72 max-w-full")} />
        </label>
        <button type="submit" className={buttonClasses({ variant: "secondary" })}><Search aria-hidden className="h-4 w-4" /> Search</button>
        {q && <Link href="/admin/students" className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-navy-800 underline underline-offset-4">Clear</Link>}
      </form>
      {rows.length === 0 ? (
        <EmptyState title={q ? "No students match your search" : "No students yet"} description={q ? "Try part of their name, email or mobile number." : "Students appear here once they register."} />
      ) : (
        <Table caption="Students" head={<><Th>Name</Th><Th>Mobile</Th><Th>City</Th><Th>Active courses</Th><Th>Joined</Th><Th>Account</Th></>}>
          {rows.map((s) => (
            <tr key={s.id}>
              <Td>
                <Link href={`/admin/students/${s.id}`} className="font-semibold text-navy-900 underline-offset-4 hover:underline">{s.name || s.email}</Link>
                <span className="block text-xs text-slate-600 [overflow-wrap:anywhere]">{s.email}</span>
              </Td>
              <Td className="whitespace-nowrap">{s.mobile || "—"}</Td>
              <Td>{s.city || "—"}</Td>
              <Td>{s.activeCourses}</Td>
              <Td className="whitespace-nowrap">{formatDate(s.joined)}</Td>
              <Td><StatusPill on={s.status !== "suspended"} onLabel="Active" offLabel="Suspended" /></Td>
            </tr>
          ))}
        </Table>
      )}
      {pages > 1 && (
        <nav aria-label="Pages" className="mt-6 flex items-center justify-between gap-4 text-sm">
          {page > 1 ? <Link href={href(page - 1)} className="inline-flex min-h-11 items-center font-semibold text-gold-700">← Newer</Link> : <span />}
          <span className="text-slate-600">Page {page} of {pages} · {total} students</span>
          {page < pages ? <Link href={href(page + 1)} className="inline-flex min-h-11 items-center font-semibold text-gold-700">Older →</Link> : <span />}
        </nav>
      )}
    </>
  );
}
