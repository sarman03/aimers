import { PageHeader } from "@/components/admin/page-header";
import { OfflinePaymentForm } from "@/components/admin/payments/offline-payment-form";
import { accessOptions } from "@/lib/admin/catalog/access";
import { todayInIndia } from "@/lib/auth/age";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function NewOfflinePaymentPage({ searchParams }: PageProps<"/admin/payments/new">) {
  await requireRole(["admin"], "/admin/payments/new");
  const sp = await searchParams;
  const email = typeof sp.email === "string" ? sp.email : undefined;
  const course = typeof sp.course === "string" ? sp.course : undefined;
  const options = await accessOptions();
  return (
    <>
      <PageHeader title="Record offline payment" description="For UPI or QR payments, bank transfers or cash. Check the money has arrived before saving." />
      <OfflinePaymentForm key={`${email}-${course}`} options={options} today={todayInIndia()} defaultEmail={email} defaultCourseId={course} />
    </>
  );
}
