import { Clock, Mail, MapPin, Phone } from "lucide-react";
import { PageHero } from "@/components/ui/page-hero";
import { Container } from "@/components/ui/container";
import { EnquiryForm } from "@/components/features/public/enquiry-form";
import { getSiteContent } from "@/lib/content/site-content";
import { ENQUIRY_PURPOSES, ENQUIRY_PURPOSE_LABELS } from "@/lib/enquiries/purposes";
import { buildMetadata } from "@/lib/seo";
import { buildWhatsAppLink, normalizeIndianNumber } from "@/lib/whatsapp";
import { Reveal } from "@/components/motion/motion";
import { WhatsAppIcon } from "@/components/brand/whatsapp-icon";

export const metadata = buildMetadata({ title: "Contact Us", description: "Admissions, course enquiries and student support.", path: "/contact" });

export default async function ContactPage() {
  const [contact, whatsapp] = await Promise.all([getSiteContent("contact"), getSiteContent("whatsapp")]);
  const hasWhatsApp = normalizeIndianNumber(whatsapp.number) !== "";
  const details = [
    { icon: Phone, label: "Phone", value: contact.phone, href: contact.phone ? `tel:${contact.phone.replace(/\s/g, "")}` : undefined },
    { icon: Mail, label: "Email", value: contact.email, href: contact.email ? `mailto:${contact.email}` : undefined },
    { icon: MapPin, label: "Address", value: contact.address },
    { icon: Clock, label: "Hours", value: contact.hours },
  ].filter((d) => d.value);

  return (
    <>
      <PageHero eyebrow="We're here to help" title="Contact us" description="Questions about admissions, courses or your account? Reach out and we'll get back to you." />
      <Container className="grid gap-10 py-14 lg:grid-cols-[1fr_1.4fr]">
        <Reveal from="left" className="space-y-6">
          {details.length > 0 && (
            <ul className="space-y-4">
              {details.map(({ icon: Icon, label, value, href }) => (
                <li key={label} className="flex gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-gold-300"><Icon className="h-5 w-5" /></span>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
                    {href ? <a href={href} className="font-medium text-navy-900 hover:underline">{value}</a> : <p className="font-medium text-navy-900">{value}</p>}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {hasWhatsApp && (
            <div className="rounded-2xl bg-[#075E54]/5 p-5 ring-1 ring-[#075E54]/15">
              <p className="flex items-center gap-2 font-semibold text-navy-900"><WhatsAppIcon className="h-5 w-5 text-[#25D366]" /> Chat on WhatsApp</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {ENQUIRY_PURPOSES.map((p) => (
                  <a key={p} href={buildWhatsAppLink(whatsapp.number, whatsapp.messages[p])} target="_blank" rel="noopener noreferrer"
                    className="rounded-lg bg-white px-3 py-2 text-sm font-medium text-navy-900 ring-1 ring-navy-100 hover:ring-[#25D366]">
                    {ENQUIRY_PURPOSE_LABELS[p]}
                  </a>
                ))}
              </div>
            </div>
          )}
        </Reveal>
        <Reveal from="right" delay={0.08} className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-navy-100 sm:p-8">
          <h2 className="text-xl font-bold">Send an enquiry</h2>
          <div className="mt-6"><EnquiryForm source="contact" /></div>
        </Reveal>
      </Container>
    </>
  );
}
