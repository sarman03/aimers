import Link from "next/link";
import { PageHeader } from "@/components/admin/page-header";
import { Table, Td, Th } from "@/components/admin/table";
import { PlanStagePill } from "@/components/features/payments/plan-schedule";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { listFeesDue } from "@/lib/admin/payments/instalments";
import { GRACE_DAYS } from "@/lib/payments/plan-limits";
import { requireRole } from "@/lib/auth/session";
import { formatDate, formatINR } from "@/lib/format";

export const instant = false;

export default async function FeesDuePage() {
  await requireRole(["admin"], "/admin/payments/due");
  const rows = await listFeesDue();
  const total = rows.reduce((n, r) => n + r.balance, 0);
  return (
    <>
      <PageHeader
        title="Fees due"
        description={`Students paying in instalments, the most overdue first. Access pauses ${GRACE_DAYS} days after a missed due date.`}
        action={<ButtonLink href="/admin/payments" variant="outline">All payments</ButtonLink>}
      />
      {rows.length === 0 ? (
        <EmptyState title="No instalments due" description="When you record a payment and tick “Paying in instalments”, the student appears here until the fee is fully paid." />
      ) : (
        <>
          <p className="mb-4 text-sm text-slate-600">{rows.length === 1 ? "1 student still owes" : `${rows.length} plans still owe`} {formatINR(total / 100)} in all.</p>
          <Table caption="Fees due" head={<><Th>Next due</Th><Th>Student</Th><Th>Course</Th><Th>Next instalment</Th><Th>Still to pay</Th><Th>Status</Th></>}>
            {rows.map((r) => (
              <tr key={r.id}>
                <Td className="whitespace-nowrap">{formatDate(r.next!.dueOn)}</Td>
                <Td>
                  <Link href={`/admin/students/${r.studentId}#instalments`} className="inline-flex min-h-11 items-center font-semibold text-navy-900 underline underline-offset-4 hover:text-gold-700">{r.student.name}</Link>
                  <span className="block text-xs text-slate-600 [overflow-wrap:anywhere]">{r.student.mobile || r.student.email}</span>
                </Td>
                <Td>{r.courses}<span className="block text-xs text-slate-600">{r.batches}</span></Td>
                <Td className="whitespace-nowrap font-semibold">{formatINR(r.next!.left / 100)}</Td>
                <Td className="whitespace-nowrap">{formatINR(r.balance / 100)} <span className="text-xs text-slate-600">of {formatINR(r.total / 100)}</span></Td>
                <Td><PlanStagePill p={r} /></Td>
              </tr>
            ))}
          </Table>
        </>
      )}
    </>
  );
}
