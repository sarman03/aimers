import { PAYMENT_STATUSES } from "@/lib/db/models/payment";

export type PaymentFilter = (typeof PAYMENT_STATUSES)[number] | "all";

export function parsePaymentStatus(v: unknown): PaymentFilter {
  return (PAYMENT_STATUSES as readonly string[]).includes(String(v)) ? (v as PaymentFilter) : "all";
}

export const PAYMENT_STATUS_LABELS: Record<PaymentFilter, string> = { all: "All", paid: "Paid", created: "Not completed", failed: "Failed", refunded: "Refunded" };
