import { formatDate, formatINR } from "@/lib/format";
import { METHOD_LABELS, type ReceiptData } from "@/lib/payments/student";

/** The printable receipt. The surrounding page marks everything else `print:hidden`. */
export function Receipt({ r }: { r: ReceiptData }) {
  const rows: [string, string][] = [
    ["Receipt number", r.receiptNo ?? "—"],
    ["Date", formatDate(r.date)],
    ["Student", r.student.name],
    ["Email", r.student.email],
    ...(r.student.mobile ? ([["Mobile", r.student.mobile]] as [string, string][]) : []),
    ["Course", r.course],
    ["Batch", r.batch],
    ["Payment method", METHOD_LABELS[r.method] ?? r.method],
    ...(r.instalment ? ([["Instalment", String(r.instalment.number)], ["Total fee", formatINR(r.instalment.total / 100)], ["Paid so far", formatINR(r.instalment.paid / 100)], ["Still to pay", formatINR((r.instalment.total - r.instalment.paid) / 100)]] as [string, string][]) : []),
    ...(r.reference ? ([["Reference", r.reference]] as [string, string][]) : []),
  ];
  return (
    <article aria-labelledby="receipt-title" className="mx-auto max-w-2xl rounded-2xl border border-navy-100 bg-white p-6 sm:p-10 print:max-w-none print:rounded-none print:border-0 print:p-0">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-navy-100 pb-6">
        <div>
          <p className="text-xl font-extrabold text-navy-900">Aimers <span className="text-gold-700">by Armaan Sood</span></p>
          <p className="mt-1 text-sm text-slate-600">Coaching for PAU CET, BSET, PPMET and nursing entrance exams</p>
        </div>
        <div className="text-right">
          <h1 id="receipt-title" className="text-2xl font-extrabold text-navy-900">Payment receipt</h1>
          {r.status === "refunded" && <p className="mt-1 text-sm font-semibold text-red-700">Refunded</p>}
        </div>
      </header>
      <dl className="mt-6 grid gap-x-6 gap-y-3 sm:grid-cols-[12rem_1fr]">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-sm font-semibold text-slate-600">{k}</dt>
            <dd className="text-navy-900 [overflow-wrap:anywhere]">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-6 flex items-baseline justify-between border-t-2 border-navy-900 pt-4">
        <span className="text-base font-bold text-navy-900">Amount paid</span>
        <span className="text-2xl font-extrabold text-navy-900">{formatINR(r.amount / 100)}</span>
      </div>
      <p className="mt-8 text-xs text-slate-600">This is a payment receipt, not a tax invoice. It was generated electronically and needs no signature.</p>
    </article>
  );
}
