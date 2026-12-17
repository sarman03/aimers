import { Plus } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { SectionTitle } from "@/components/public-ui/heading";
import type { FaqItem } from "@/lib/content/types";
import { Stagger, StaggerItem } from "@/components/motion/motion";

export function FaqPreview({ faqs }: { faqs: FaqItem[] }) {
  if (faqs.length === 0) return null;
  return (
    <section className="bg-mist py-20 sm:py-28">
      <Container className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
        <SectionTitle
          title="Questions students ask"
          description="Can't find yours? Ask us on WhatsApp or send an enquiry."
          action={<ButtonLink href="/faq" variant="outline" className="rounded-xl">All questions</ButtonLink>}
          className="sm:flex-col sm:items-start lg:sticky lg:top-28 lg:self-start"
        />
        <Stagger step={0.06} className="divide-y divide-navy-100 rounded-[20px] bg-white px-5 ring-1 ring-inset ring-navy-100 sm:px-7">
          {faqs.map((f) => (
            <StaggerItem key={f.id}>
            <details className="group py-1">
              <summary className="flex min-h-14 list-none items-center justify-between gap-4 py-4 font-display text-lg font-semibold text-navy-900 [&::-webkit-details-marker]:hidden">
                {f.question}
                <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-mist text-navy-700 transition-transform duration-300 group-open:rotate-45">
                  <Plus className="h-4 w-4" />
                </span>
              </summary>
              <p className="pb-5 pr-10 text-[15px] leading-relaxed text-slate-600">{f.answer}</p>
            </details>
            </StaggerItem>
          ))}
        </Stagger>
      </Container>
    </section>
  );
}
