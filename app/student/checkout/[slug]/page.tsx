import Link from "next/link";
import { notFound } from "next/navigation";
import { FlaskConical, ShieldCheck } from "lucide-react";
import { CheckoutForm } from "@/components/features/payments/checkout-form";
import { ButtonLink } from "@/components/ui/button";
import { needsGuardianConsent, todayInIndia } from "@/lib/auth/age";
import { requireRole } from "@/lib/auth/session";
import { discountPercent, formatINR, formatValidity } from "@/lib/format";
import { getCheckoutView } from "@/lib/payments/checkout-view";
import { isTestMode } from "@/lib/payments/gateway";
import { CONSENT_MESSAGE } from "@/lib/payments/checkout";
import { payNowAction } from "./actions";

export const instant = false;

export default async function CheckoutPage({ params }: PageProps<"/student/checkout/[slug]">) {
  const { slug } = await params;
  const user = await requireRole(["student"], `/student/checkout/${slug}`);
  const view = await getCheckoutView(slug, user.id);
  if (!view) notFound();
  const { course, batches } = view;
  const discount = discountPercent(course.price, course.mrp);
  const waiting = needsGuardianConsent(user, todayInIndia());

  return (
    <div className="mx-auto max-w-2xl">
      <nav aria-label="Breadcrumb" className="text-sm text-slate-600">
        <Link href={`/courses/${course.slug}`} className="font-semibold text-navy-800 underline-offset-4 hover:underline">{course.title}</Link> / Checkout
      </nav>
      <h1 className="mt-3 text-3xl font-extrabold">Checkout</h1>

      <section aria-label="Order summary" className="mt-6 rounded-2xl border border-navy-100 bg-white p-6">
        <p className="text-lg font-bold text-navy-900">{course.title}</p>
        <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-slate-600"><ShieldCheck className="h-4 w-4 text-gold-700" />{formatValidity(course.validityDays)} from activation</p>
        <div className="mt-4 flex items-baseline gap-3 border-t border-navy-100 pt-4">
          <span className="text-sm font-semibold text-slate-600">Total</span>
          <span className="ml-auto text-2xl font-extrabold text-navy-900">{course.isFree ? "Free" : formatINR(course.price)}</span>
          {!course.isFree && discount !== null && course.mrp !== null && <span className="text-slate-500 line-through">{formatINR(course.mrp)}</span>}
        </div>
      </section>

      <div className="mt-6 rounded-2xl border border-navy-100 bg-white p-6">
        {view.activeEnrolmentId ? (
          <div>
            <p className="font-bold text-navy-900">You&rsquo;re already enrolled in this course.</p>
            <ButtonLink href={`/student/courses/${view.activeEnrolmentId}`} className="mt-4">Go to my course</ButtonLink>
          </div>
        ) : waiting ? (
          <p className="rounded-xl border border-gold-300 bg-gold-50 p-4 text-sm text-navy-900">
            <strong>{CONSENT_MESSAGE}</strong> We&rsquo;ve emailed them a link. Contact us if they need it sent again.
          </p>
        ) : batches.length === 0 ? (
          <div>
            <p className="font-bold text-navy-900">No batches are open right now.</p>
            <p className="mt-1 text-sm text-slate-600">Send us an enquiry and we&rsquo;ll tell you when the next batch opens.</p>
            <ButtonLink href="/contact" variant="outline" className="mt-4">Contact us</ButtonLink>
          </div>
        ) : (
          <CheckoutForm action={payNowAction} courseId={course.id} price={course.price} isFree={course.isFree} batches={batches} />
        )}
      </div>

      {isTestMode() && !course.isFree && (
        <p className="mt-4 flex items-start gap-2 rounded-xl bg-navy-50 p-4 text-sm text-navy-900">
          <FlaskConical aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-navy-700" />
          <span><strong>Test mode:</strong> payments are simulated and no money is charged.</span>
        </p>
      )}
    </div>
  );
}
