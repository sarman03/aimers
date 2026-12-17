import { Clock, Mail, Phone } from "lucide-react";
import { Container } from "@/components/ui/container";
import { EnquiryForm } from "@/components/features/public/enquiry-form";
import type { SiteContentMap } from "@/lib/content/site-content";
import { Reveal } from "@/components/motion/motion";

export function EnquirySection({ contact }: { contact: SiteContentMap["contact"] }) {
  return (
    <section id="enquiry" className="scroll-mt-24 py-20 sm:py-28">
      <Container>
        <Reveal from="scale" className="grid gap-10 overflow-hidden rounded-[28px] bg-white ring-1 ring-inset ring-navy-100 lg:grid-cols-[1fr_1.3fr]">
          <div data-surface="dark" className="night grain relative p-7 text-white sm:p-10">
            <div className="relative">
              <h2 className="font-display text-3xl font-bold leading-[1.08] text-white sm:text-[2.6rem]">Admission enquiry</h2>
              <p className="mt-4 max-w-md text-lg leading-relaxed text-navy-100/80">
                Share your details and our team will call you back to help you choose the right course.
              </p>
              <ul className="mt-8 space-y-4 text-[15px]">
                {contact.phone && <li className="flex items-center gap-3"><Phone aria-hidden className="h-4 w-4 text-gold-200" /><a href={`tel:${contact.phone.replace(/\s/g, "")}`} className="hover:text-gold-200">{contact.phone}</a></li>}
                {contact.email && <li className="flex items-center gap-3"><Mail aria-hidden className="h-4 w-4 text-gold-200" /><a href={`mailto:${contact.email}`} className="break-all hover:text-gold-200">{contact.email}</a></li>}
                {contact.hours && <li className="flex items-center gap-3"><Clock aria-hidden className="h-4 w-4 text-gold-200" />{contact.hours}</li>}
              </ul>
            </div>
          </div>
          <div className="px-6 pb-8 sm:px-10 lg:py-10 lg:pl-0">
            <EnquiryForm source="home" />
          </div>
        </Reveal>
      </Container>
    </section>
  );
}
