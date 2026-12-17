import { Clock, Mail, MapPin, Phone } from "lucide-react";
import { PageHero } from "@/components/ui/page-hero";
import { Container } from "@/components/ui/container";
import { Reveal, Stagger, StaggerItem } from "@/components/motion/motion";
import { WhatsAppIcon } from "@/components/brand/whatsapp-icon";
import { EnquiryForm } from "@/components/features/public/enquiry-form";
import { getSiteContent } from "@/lib/content/site-content";
import { ENQUIRY_PURPOSES, ENQUIRY_PURPOSE_LABELS } from "@/lib/enquiries/purposes";
import { buildMetadata } from "@/lib/seo";
import { buildWhatsAppLink, normalizeIndianNumber } from "@/lib/whatsapp";

export const metadata = buildMetadata({ title: "Contact Us", description: "Admissions, course enquiries and student support.", path: "/contact" });

export default async function ContactPage() {
  const [contact, whatsapp] = await Promise.all([getSiteContent("contact"), getSiteContent("whatsapp")]);
  const hasWhatsApp = normalizeIndianNumber(whatsapp.number) !== "";
  const details = [
    { icon: Phone, label: "Call us", value: contact.phone, href: contact.phone ? `tel:${contact.phone.replace(/\s/g, "")}` : undefined },
    { icon: Mail, label: "Email us", value: contact.email, href: contact.email ? `mailto:${contact.email}` : undefined },
    { icon: MapPin, label: "Visit us", value: contact.address },
    { icon: Clock, label: "Office hours", value: contact.hours },
  ].filter((d) => d.value);

  return (
    <>
      <PageHero title="Contact us" description="Questions about admissions, courses or your account? Reach out and we'll get back to you." />
      <section className="py-16 sm:py-24">
        <Container className="grid grid-cols-1 gap-10 lg:grid-cols-[1fr_1.3fr] lg:gap-14">
          <div className="min-w-0 space-y-6">
            {details.length > 0 && (
              <Stagger as="ul" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1">
                {details.map(({ icon: Icon, label, value, href }) => (
                  <StaggerItem as="li" key={label} className="flex min-w-0 items-center gap-4 rounded-[20px] border border-navy-100 bg-white p-5">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-gold-200"><Icon aria-hidden className="h-5 w-5" /></span>
                    <span className="min-w-0">
                      <span className="block text-sm text-slate-500">{label}</span>
                      {href ? (
                        <a href={href} className="block font-display text-lg [overflow-wrap:anywhere] font-semibold text-navy-900 hover:text-gold-700">{value}</a>
                      ) : (
                        <span className="block font-display text-lg font-semibold text-navy-900">{value}</span>
                      )}
                    </span>
                  </StaggerItem>
                ))}
              </Stagger>
            )}
            {hasWhatsApp && (
              <Reveal className="rounded-[20px] bg-[#25D366]/[0.07] p-6 ring-1 ring-inset ring-[#25D366]/25">
                <h2 className="flex items-center gap-2.5 font-display text-xl font-bold text-navy-900">
                  <WhatsAppIcon className="h-6 w-6 text-[#25D366]" /> Chat on WhatsApp
                </h2>
                <p className="mt-1 text-[15px] text-slate-600">Pick a topic and we&rsquo;ll start the chat with a message for you.</p>
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  {ENQUIRY_PURPOSES.map((p) => (
                    <a
                      key={p}
                      href={buildWhatsAppLink(whatsapp.number, whatsapp.messages[p])}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex min-h-11 items-center rounded-xl bg-white px-4 text-sm font-semibold text-navy-900 ring-1 ring-inset ring-navy-100 transition hover:ring-[#25D366]"
                    >
                      {ENQUIRY_PURPOSE_LABELS[p]}
                    </a>
                  ))}
                </div>
              </Reveal>
            )}
          </div>
          <Reveal from="right" delay={0.08} className="rounded-[28px] bg-white p-6 shadow-[0_32px_64px_-40px_rgb(11_31_58/0.45)] ring-1 ring-inset ring-navy-100 sm:p-10">
            <h2 className="font-display text-3xl font-bold text-navy-900">Send an enquiry</h2>
            <p className="mt-2 text-[15px] text-slate-600">Share your details and our team will call you back to help you choose the right course.</p>
            <div className="mt-8"><EnquiryForm source="contact" /></div>
          </Reveal>
        </Container>
      </section>
    </>
  );
}
