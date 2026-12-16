import { Clock, Mail, Phone } from "lucide-react";
import { Container } from "@/components/ui/container";
import { Reveal } from "@/components/motion/motion";
import { EnquiryForm } from "@/components/features/public/enquiry-form";
import type { SiteContentMap } from "@/lib/content/site-content";

export function EnquirySection({ contact }: { contact: SiteContentMap["contact"] }) {
  return (
    <section id="enquiry" className="bg-navy-50/60 py-16 sm:py-24">
      <Container className="grid gap-10 lg:grid-cols-[1fr_1.4fr]">
        <Reveal>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-gold-700">Talk to us</p>
          <h2 className="mt-2 text-3xl font-bold sm:text-4xl">Admission enquiry</h2>
          <p className="mt-3 text-slate-600">Share your details and our team will call you back to help you choose the right course.</p>
          <ul className="mt-6 space-y-3 text-sm">
            {contact.phone && <li className="flex items-center gap-2"><Phone className="h-4 w-4 text-gold-700" />{contact.phone}</li>}
            {contact.email && <li className="flex items-center gap-2"><Mail className="h-4 w-4 text-gold-700" />{contact.email}</li>}
            {contact.hours && <li className="flex items-center gap-2"><Clock className="h-4 w-4 text-gold-700" />{contact.hours}</li>}
          </ul>
        </Reveal>
        <Reveal delay={0.1} className="rounded-2xl bg-white p-6 shadow-xl shadow-navy-900/5 ring-1 ring-navy-100 sm:p-8">
          <EnquiryForm source="home" />
        </Reveal>
      </Container>
    </section>
  );
}
