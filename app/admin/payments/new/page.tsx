import Link from "next/link";
import { PageHeader } from "@/components/admin/page-header";
import { OfflinePaymentForm } from "@/components/admin/payments/offline-payment-form";
import { accessOptions } from "@/lib/admin/catalog/access";
import { studentConsentPending } from "@/lib/admin/students/students";
import { todayInIndia } from "@/lib/auth/age";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function NewOfflinePaymentPage({ searchParams }: PageProps<"/admin/payments/new">) {
  await requireRole(["admin"], "/admin/payments/new");
  const sp = await searchParams;
  const email = typeof sp.email === "string" ? sp.email : undefined;
  const course = typeof sp.course === "string" ? sp.course : undefined;
  const [options, pending] = await Promise.all([accessOptions(), email ? studentConsentPending(email) : null]);
  return (
    <>
      <PageHeader title="Record offline payment" description="For UPI or QR payments, bank transfers or cash. Check the money has arrived before saving." />
      {pending && (
        <p className="mb-4 max-w-3xl rounded-xl border border-gold-300 bg-gold-50 p-4 text-sm text-navy-900">
          <strong>This student is under 18</strong> and their parent or guardian hasn&rsquo;t confirmed yet. Get the confirmation before giving access. You can record it on{" "}
          <Link href={`/admin/students/${pending}`} className="font-semibold underline underline-offset-4">the student&rsquo;s page</Link>.
        </p>
      )}
      <OfflinePaymentForm key={`${email}-${course}`} options={options} today={todayInIndia()} defaultEmail={email} defaultCourseId={course} />
    </>
  );
}
