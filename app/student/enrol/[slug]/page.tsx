import Link from "next/link";
import { notFound } from "next/navigation";
import { OpenWhatsApp } from "@/components/features/enrol/open-whatsapp";
import { ButtonLink } from "@/components/ui/button";
import { needsGuardianConsent, todayInIndia } from "@/lib/auth/age";
import { requireRole } from "@/lib/auth/session";
import { getSiteContent } from "@/lib/content/site-content";
import { getEnrolView } from "@/lib/enrolments/requests";
import { formatDate } from "@/lib/format";
import { buildWhatsAppLink, normalizeIndianNumber } from "@/lib/whatsapp";
import { noteEnrolRequest } from "./actions";

export const instant = false;

export default async function EnrolPage({ params }: PageProps<"/student/enrol/[slug]">) {
  const { slug } = await params;
  const user = await requireRole(["student"], `/student/enrol/${slug}`);
  const [view, whatsapp] = await Promise.all([getEnrolView(slug, user.id), getSiteContent("whatsapp")]);
  if (!view) notFound();
  const { course, batch } = view;
  const steps = [
    "Send the message we've written for you on WhatsApp.",
    "Our team replies with the fee and the payment QR.",
    "Once your payment is confirmed, we activate your access and your course appears in My courses.",
  ];

  return (
    <div className="mx-auto max-w-2xl">
      <nav aria-label="Breadcrumb" className="text-sm text-slate-600">
        <Link href={`/courses/${course.slug}`} className="font-semibold text-navy-800 underline-offset-4 hover:underline">{course.title}</Link> / Enrol
      </nav>
      <h1 className="mt-3 text-3xl font-extrabold">Enrol in {course.title}</h1>
      {batch && <p className="mt-2 text-slate-600">{batch.name}, starts {formatDate(batch.startDate)}</p>}

      <div className="mt-6 rounded-2xl border border-navy-100 bg-white p-6">
        {view.activeEnrolmentId ? (
          <>
            <p className="font-bold text-navy-900">You&rsquo;re already enrolled in this course.</p>
            <ButtonLink href={`/student/courses/${view.activeEnrolmentId}`} className="mt-4">Go to my course</ButtonLink>
          </>
        ) : !normalizeIndianNumber(whatsapp.number) ? (
          <>
            <p className="font-bold text-navy-900">Send us an enquiry and we&rsquo;ll help you enrol.</p>
            <ButtonLink href="/contact" className="mt-4">Contact us</ButtonLink>
          </>
        ) : (
          <>
            <ol className="grid gap-4">
              {steps.map((s, i) => (
                <li key={s} className="flex gap-3 text-[15px] leading-relaxed text-slate-700">
                  <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-navy-900 text-sm font-bold text-gold-200">{i + 1}</span>
                  {s}
                </li>
              ))}
            </ol>
            <OpenWhatsApp href={buildWhatsAppLink(whatsapp.number, view.message)} courseId={course.id} note={noteEnrolRequest} />
            <p className="mt-6 text-sm font-semibold text-navy-900">Your message</p>
            <p className="mt-2 whitespace-pre-line rounded-xl bg-mist p-4 text-sm text-slate-700 [overflow-wrap:anywhere]">{view.message}</p>
            {needsGuardianConsent(user, todayInIndia()) && (
              <p className="mt-4 rounded-xl border border-gold-300 bg-gold-50 p-4 text-sm text-navy-900">
                You&rsquo;re under 18, so we also need your parent or guardian to confirm your account. We&rsquo;ve emailed them a link.
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
