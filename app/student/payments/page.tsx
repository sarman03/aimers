import Link from "next/link";
import { Table, Td, Th } from "@/components/admin/table";
import { EmptyState } from "@/components/ui/empty-state";
import { requireRole } from "@/lib/auth/session";
import { formatDate, formatINR } from "@/lib/format";
import { METHOD_LABELS, listMyPayments } from "@/lib/payments/student";

export const instant = false;

export default async function MyPaymentsPage() {
  const user = await requireRole(["student"], "/student/payments");
  const payments = await listMyPayments(user.id);
  return (
    <>
      <h1 className="text-3xl font-extrabold">Payments</h1>
      <p className="mt-2 text-slate-600">Your payments and receipts.</p>
      <div className="mt-8">
        {payments.length === 0 ? (
          <EmptyState title="No payments yet" description="Once we confirm your payment, its receipt appears here." />
        ) : (
          <Table caption="Your payments" head={<><Th>Date</Th><Th>Course</Th><Th>Amount</Th><Th>Method</Th><Th>Receipt</Th></>}>
            {payments.map((p) => (
              <tr key={p.id}>
                <Td>{formatDate(p.date)}</Td>
                <Td><span className="font-semibold text-navy-900">{p.course}</span><span className="block text-xs text-slate-600">{p.batch}</span></Td>
                <Td>{formatINR(p.amount / 100)}{p.status === "refunded" && <span className="block text-xs font-bold text-red-700">Refunded</span>}</Td>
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
