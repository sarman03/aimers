import { PageHeader } from "@/components/admin/page-header";
import { OfflinePaymentForm } from "@/components/admin/payments/offline-payment-form";
import { batchOptions } from "@/lib/admin/catalog/batches";
import { todayInIndia } from "@/lib/auth/age";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function NewOfflinePaymentPage({ searchParams }: PageProps<"/admin/payments/new">) {
  await requireRole(["admin"], "/admin/payments/new");
  const email = (await searchParams).email;
  return (
    <>
      <PageHeader title="Record offline payment" description="For bank transfers, UPI to the institute's account, or cash. Check the money has arrived before saving." />
      <OfflinePaymentForm batches={await batchOptions()} today={todayInIndia()} defaultEmail={typeof email === "string" ? email : undefined} />
    </>
  );
}
