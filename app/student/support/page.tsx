import Link from "next/link";
import { Mail } from "lucide-react";
import { FeedbackForm } from "@/components/features/support/feedback-form";
import { buttonClasses } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/session";
import { getSiteContent } from "@/lib/content/site-content";
import { feedbackOptions } from "@/lib/feedback/feedback";
import { buildWhatsAppLink, normalizeIndianNumber } from "@/lib/whatsapp";
import { WhatsAppIcon } from "@/components/brand/whatsapp-icon";

export const instant = false;

export default async function SupportPage() {
  const user = await requireRole(["student"], "/student/support");
  const [whatsapp, options] = await Promise.all([getSiteContent("whatsapp"), feedbackOptions(user.id)]);
  const wa = normalizeIndianNumber(whatsapp.number) ? buildWhatsAppLink(whatsapp.number, whatsapp.messages.support) : null;
  return (
    <>
      <h1 className="text-3xl font-extrabold">Support</h1>
      <p className="mt-2 text-slate-600">Need help with a class, a payment or your account? Reach us here.</p>
      <div className="mt-6 flex flex-wrap gap-3">
        {wa && (
          <a href={wa} target="_blank" rel="noopener noreferrer" className={buttonClasses({})}>
            <WhatsAppIcon className="h-4 w-4" /> Message us on WhatsApp
          </a>
        )}
        <Link href="/contact" className={buttonClasses({ variant: "outline" })}>
          <Mail aria-hidden className="h-4 w-4" /> Contact form
        </Link>
      </div>
      <section aria-labelledby="feedback" className="mt-10 max-w-3xl">
        <h2 id="feedback" className="text-xl font-bold">Send feedback</h2>
        <p className="mb-4 mt-1 text-sm text-slate-600">Tell us about a class, a course or anything else. It helps us teach better.</p>
        <FeedbackForm courses={options.courses} classes={options.classes} />
      </section>
    </>
  );
}
