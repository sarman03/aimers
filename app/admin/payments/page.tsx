import Link from "next/link";
import { Download, Search } from "lucide-react";
import { PageHeader } from "@/components/admin/page-header";
import { inputClass } from "@/components/admin/fields";
import { PaymentsTable } from "@/components/admin/payments/payments-table";
import { ButtonLink, buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { listPaymentsAdmin } from "@/lib/admin/payments/payments";
import { PAYMENT_STATUS_LABELS, parsePaymentStatus, type PaymentFilter } from "@/lib/admin/payments/status";
import { requireRole } from "@/lib/auth/session";
import { cn } from "@/lib/utils";

export const instant = false;

const TABS: PaymentFilter[] = ["all", "paid", "created", "refunded", "failed"];

export default async function PaymentsPage({ searchParams }: PageProps<"/admin/payments">) {
  await requireRole(["admin"], "/admin/payments");
  const sp = await searchParams;
  const status = parsePaymentStatus(sp.status);
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 100) : "";
  const page = Number(sp.page ?? 1) || 1;
  const { rows, total, pageSize } = await listPaymentsAdmin({ status, q, page });
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const qs = (over: Record<string, string | number>) => {
    const p = new URLSearchParams({ ...(status !== "all" && { status }), ...(q && { q }) });
    for (const [k, v] of Object.entries(over)) if (v === "" || v === 1 || v === "all") p.delete(k); else p.set(k, String(v));
    const s = p.toString();
    return s ? `?${s}` : "";
  };
  return (
    <>
      <PageHeader
        title="Payments"
        description="Every payment recorded by your team, with its receipt."
        action={<span className="flex flex-wrap gap-3"><ButtonLink href="/admin/payments/due" variant="outline">Fees due</ButtonLink><ButtonLink href="/admin/payments/new">Record offline payment</ButtonLink></span>}
      />
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <nav aria-label="Payment status" className="flex flex-wrap gap-2">
          {TABS.map((t) => (
            <Link
              key={t}
              href={`/admin/payments${qs({ status: t, page: 1 })}`}
              aria-current={t === status ? "page" : undefined}
              className={cn("inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold", t === status ? "border-navy-900 bg-navy-900 text-white" : "border-navy-200 bg-white text-navy-900 hover:bg-navy-50")}
            >
              {PAYMENT_STATUS_LABELS[t]}
            </Link>
          ))}
        </nav>
        <div className="flex flex-wrap items-end gap-2">
          <form role="search" action="/admin/payments" className="flex items-end gap-2">
            {status !== "all" && <input type="hidden" name="status" value={status} />}
            <label className="grid gap-1 text-sm font-semibold text-navy-900">
              Search
              <input name="q" defaultValue={q} placeholder="Name, email, receipt or reference" className={cn(inputClass, "w-64 max-w-full")} />
            </label>
            <button type="submit" className={buttonClasses({ variant: "secondary" })}><Search aria-hidden className="h-4 w-4" /><span className="sr-only sm:not-sr-only">Search</span></button>
          </form>
          <a href={`/admin/payments/export${qs({ page: 1 })}`} className={buttonClasses({ variant: "outline" })}>
            <Download aria-hidden className="h-4 w-4" /> CSV
          </a>
        </div>
      </div>
      {rows.length === 0 ? (
        <EmptyState title={q ? "No payments match your search" : "No payments yet"} description={q ? "Try a different name, email or receipt number." : "Online purchases and offline payments you record appear here."} />
      ) : (
        <PaymentsTable rows={rows} caption="Payments" />
      )}
      {pages > 1 && (
        <nav aria-label="Pages" className="mt-6 flex items-center justify-between gap-4 text-sm">
          {page > 1 ? <Link href={`/admin/payments${qs({ page: page - 1 })}`} className="inline-flex min-h-11 items-center font-semibold text-gold-700">← Newer</Link> : <span />}
          <span className="text-slate-600">Page {page} of {pages} · {total} payments</span>
          {page < pages ? <Link href={`/admin/payments${qs({ page: page + 1 })}`} className="inline-flex min-h-11 items-center font-semibold text-gold-700">Older →</Link> : <span />}
        </nav>
      )}
    </>
  );
}
