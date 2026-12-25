import Link from "next/link";
import { Table, Td, Th } from "@/components/admin/table";
import { formatDate, formatINR } from "@/lib/format";
import type { AdminPaymentRow } from "@/lib/admin/payments/payments";
import { METHOD_LABELS } from "@/lib/payments/student";
import { PaymentStatus } from "./payment-status";

export function PaymentsTable({ rows, caption, showStudent = true }: { rows: AdminPaymentRow[]; caption: string; showStudent?: boolean }) {
  return (
    <Table
      caption={caption}
      head={<><Th>Date</Th>{showStudent && <Th>Student</Th>}<Th>Course</Th><Th>Amount</Th><Th>Method</Th><Th>Status</Th><Th>Receipt</Th></>}
    >
      {rows.map((p) => (
        <tr key={p.id}>
          <Td className="whitespace-nowrap">{formatDate(p.date)}</Td>
          {showStudent && (
            <Td>
              <Link href={`/admin/students/${p.student.id}`} className="font-semibold text-navy-900 underline-offset-4 hover:underline">{p.student.name}</Link>
              <span className="block text-xs text-slate-600 [overflow-wrap:anywhere]">{p.student.email}</span>
            </Td>
          )}
          <Td>{p.course}<span className="block text-xs text-slate-600">{p.batch}</span></Td>
          <Td className="whitespace-nowrap font-semibold">{formatINR(p.amount / 100)}{p.instalment && <span className="block text-xs font-normal text-slate-600">Instalment {p.instalment}</span>}</Td>
          <Td>{METHOD_LABELS[p.method] ?? p.method}{p.reference && <span className="block text-xs text-slate-600 [overflow-wrap:anywhere]">{p.reference}</span>}</Td>
          <Td><PaymentStatus status={p.status} /></Td>
          <Td>
            {p.receiptNo ? (
              <Link href={`/admin/payments/${p.id}/receipt`} className="inline-flex min-h-11 items-center whitespace-nowrap font-semibold text-navy-800 underline underline-offset-4 hover:text-gold-700">
                {p.receiptNo}
              </Link>
            ) : (
              <span className="text-slate-500">—</span>
            )}
          </Td>
        </tr>
      ))}
    </Table>
  );
}
