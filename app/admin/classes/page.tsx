import Link from "next/link";
import { PageHeader } from "@/components/admin/page-header";
import { Table, Td, Th } from "@/components/admin/table";
import { ApprovalChip, ClassStatus } from "@/components/features/classes/class-status";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { countPendingClasses, listClassesAdmin } from "@/lib/admin/classes/classes";
import { requireRole } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export const instant = false;

export default async function ClassesPage({ searchParams }: PageProps<"/admin/classes">) {
  await requireRole(["admin"], "/admin/classes");
  const sp = await searchParams;
  const when = sp.when === "past" ? "past" : "upcoming";
  const page = Number(sp.page ?? 1) || 1;
  const [{ rows, total, pageSize }, waiting] = await Promise.all([listClassesAdmin({ when, page }), countPendingClasses()]);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const href = (w: string, p = 1) => `/admin/classes?when=${w}${p > 1 ? `&page=${p}` : ""}`;
  return (
    <>
      <PageHeader title="Live classes" description="Google Meet classes for your batches. Only enrolled students can open the link, from 15 minutes before the start." action={<ButtonLink href="/admin/classes/new">Schedule class</ButtonLink>} />
      {waiting > 0 && (
        <p role="status" className="mb-6 rounded-xl border border-gold-300 bg-gold-50 p-4 text-sm font-semibold text-navy-900">
          {waiting === 1 ? "1 class from a teacher is" : `${waiting} classes from teachers are`} waiting for your approval. Look for &ldquo;Waiting for approval&rdquo; below.
        </p>
      )}
      <nav aria-label="Class list" className="mb-6 flex flex-wrap gap-2">
        {(["upcoming", "past"] as const).map((w) => (
          <Link
            key={w}
            href={href(w)}
            aria-current={w === when ? "page" : undefined}
            className={cn("inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold", w === when ? "border-navy-900 bg-navy-900 text-white" : "border-navy-200 bg-white text-navy-900 hover:bg-navy-50")}
          >
            {w === "upcoming" ? "Upcoming" : "Past"}
          </Link>
        ))}
      </nav>
      {rows.length === 0 ? (
        <EmptyState title={when === "upcoming" ? "No upcoming classes" : "No past classes"} description={when === "upcoming" ? "Schedule a class and paste its Google Meet link." : undefined} />
      ) : (
        <Table caption={when === "upcoming" ? "Upcoming classes" : "Past classes"} head={<><Th>When</Th><Th>Class</Th><Th>Batches</Th><Th>Teacher</Th><Th>Status</Th></>}>
          {rows.map((c) => (
            <tr key={c.id}>
              <Td className="whitespace-nowrap">{formatDateTime(c.startAt)}<span className="block text-xs text-slate-600">{c.durationMin} min</span></Td>
              <Td>
                <Link href={`/admin/classes/${c.id}`} className="font-semibold text-navy-900 underline-offset-4 hover:underline">{c.title}</Link>
                <span className="block text-xs text-slate-600">{[c.subject, c.chapter, c.topic].filter(Boolean).join(" › ")}</span>
              </Td>
              <Td>{c.batches.map((b) => b.label).join(", ")}</Td>
              <Td>
                {c.teacher || <span className="text-slate-500">—</span>}
                {c.requestedBy && <span className="block text-xs text-slate-600">Scheduled by {c.requestedBy}</span>}
              </Td>
              <Td>{c.approval === "approved" || c.displayStatus === "cancelled" ? <ClassStatus status={c.displayStatus} /> : <ApprovalChip approval={c.approval} />}</Td>
            </tr>
          ))}
        </Table>
      )}
      {pages > 1 && (
        <nav aria-label="Pages" className="mt-6 flex items-center justify-between gap-4 text-sm">
          {page > 1 ? <Link href={href(when, page - 1)} className="inline-flex min-h-11 items-center font-semibold text-gold-700">← Previous</Link> : <span />}
          <span className="text-slate-600">Page {page} of {pages}</span>
          {page < pages ? <Link href={href(when, page + 1)} className="inline-flex min-h-11 items-center font-semibold text-gold-700">Next →</Link> : <span />}
        </nav>
      )}
    </>
  );
}
