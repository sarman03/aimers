import Link from "next/link";
import { PayInstalment, planNotice } from "@/components/features/payments/pay-instalment";
import { PlanSchedule } from "@/components/features/payments/plan-schedule";
import { listPlans } from "@/lib/payments/instalments";
import { Table, Td, Th } from "@/components/admin/table";
import { EmptyState } from "@/components/ui/empty-state";
import { requireRole } from "@/lib/auth/session";
import { formatDate, formatINR } from "@/lib/format";
import { METHOD_LABELS, listMyPayments } from "@/lib/payments/student";

export const instant = false;

export default async function MyPaymentsPage() {
  const user = await requireRole(["student"], "/student/payments");
  const [payments, plans] = await Promise.all([listMyPayments(user.id), listPlans({ student: user.id })]);
  return (
    <>
      <h1 className="text-3xl font-extrabold">Payments</h1>
      <p className="mt-2 text-slate-600">Your payments and receipts.</p>
      {plans.length > 0 && (
        <section aria-labelledby="instalments" className="mt-8">
          <h2 id="instalments" className="text-xl font-bold">Instalments</h2>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            {plans.map((p) => (
              <article key={p.id} aria-label={`Instalments for ${p.courses}`} className="rounded-2xl border border-navy-100 bg-white p-5">
                <PlanSchedule p={p} headingLevel={3} />
                {p.status === "active" && p.next && (
                  <div className="mt-4 border-t border-navy-100 pt-4">
                    {planNotice(p) && <p className="mb-3 text-sm text-navy-900">{planNotice(p)}</p>}
                    <PayInstalment p={p} student={user} />
                  </div>
                )}
              </article>
            ))}
          </div>
          <h2 className="mt-10 text-xl font-bold">Receipts</h2>
        </section>
      )}
      <div className={plans.length > 0 ? "mt-4" : "mt-8"}>
        {payments.length === 0 ? (
          <EmptyState title="No payments yet" description="Once we confirm your payment, its receipt appears here." />
        ) : (
          <Table caption="Your payments" head={<><Th>Date</Th><Th>Course</Th><Th>Amount</Th><Th>Method</Th><Th>Receipt</Th></>}>
            {payments.map((p) => (
              <tr key={p.id}>
                <Td>{formatDate(p.date)}</Td>
                <Td><span className="font-semibold text-navy-900">{p.course}</span><span className="block text-xs text-slate-600">{p.batch}</span></Td>
                <Td>{formatINR(p.amount / 100)}{p.instalment && <span className="block text-xs text-slate-600">Instalment {p.instalment.number}</span>}{p.status === "refunded" && <span className="block text-xs font-bold text-red-700">Refunded</span>}</Td>
                <Td>{METHOD_LABELS[p.method] ?? p.method}</Td>
                <Td>
                  <Link href={`/student/payments/${p.id}/receipt`} className="inline-flex min-h-11 items-center font-semibold text-navy-800 underline underline-offset-4 hover:text-gold-700">
                    {p.receiptNo ?? "View"}<span className="sr-only"> receipt for {p.course}</span>
                  </Link>
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </div>
    </>
  );
}
