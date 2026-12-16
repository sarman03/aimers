import { PAYMENT_STATUS_LABELS, type PaymentFilter } from "@/lib/admin/payments/status";
import { cn } from "@/lib/utils";

const STYLES: Record<Exclude<PaymentFilter, "all">, string> = {
  paid: "bg-emerald-50 text-emerald-800",
  created: "bg-slate-100 text-slate-700",
  failed: "bg-red-50 text-red-800",
  refunded: "bg-gold-50 text-gold-700",
};

export function PaymentStatus({ status }: { status: Exclude<PaymentFilter, "all"> }) {
  return <span className={cn("inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold", STYLES[status])}>{PAYMENT_STATUS_LABELS[status]}</span>;
}
