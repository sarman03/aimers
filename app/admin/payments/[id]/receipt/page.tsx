import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/features/payments/print-button";
import { Receipt } from "@/components/features/payments/receipt";
import { requireRole } from "@/lib/auth/session";
import { getReceipt } from "@/lib/payments/student";

export const instant = false;

export default async function AdminReceiptPage({ params }: PageProps<"/admin/payments/[id]/receipt">) {
  const { id } = await params;
  await requireRole(["admin"], `/admin/payments/${id}/receipt`);
  const r = await getReceipt(id);
  if (!r) notFound();
  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href="/admin/payments" className="inline-flex min-h-11 items-center font-semibold text-navy-800 underline-offset-4 hover:underline">← Back to payments</Link>
        <PrintButton />
      </div>
      <Receipt r={r} />
    </>
  );
}
