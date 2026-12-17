import { PageHero } from "@/components/ui/page-hero";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { ButtonLink } from "@/components/ui/button";
import { JsonLd } from "@/components/seo/json-ld";
import { listFaqs } from "@/lib/content/resources";
import { buildMetadata, faqJsonLd } from "@/lib/seo";
import { Reveal } from "@/components/motion/motion";

export const metadata = buildMetadata({ title: "FAQ", description: "Answers to common questions about admissions, courses, payments and classes.", path: "/faq" });

export default async function FaqPage() {
  const faqs = await listFaqs();
  const categories = [...new Set(faqs.map((f) => f.category))];
  return (
    <>
      {faqs.length > 0 && <JsonLd data={faqJsonLd(faqs)} />}
      <PageHero eyebrow="Help" title="Frequently asked questions" description="Can't find your answer? Message us on WhatsApp or send an enquiry." />
      <Container className="max-w-3xl py-14">
        {faqs.length === 0 && <EmptyState title="FAQs are being added" />}
        {categories.map((cat) => (
          <Reveal as="section" key={cat} className="mb-10">
            <h2 className="text-xl font-bold">{cat}</h2>
            <div className="mt-4 divide-y divide-navy-100 rounded-2xl border border-navy-100">
              {faqs.filter((f) => f.category === cat).map((f) => (
                <details key={f.id} className="group p-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-navy-900">
                    {f.question}
                    <span aria-hidden className="text-xl text-gold-600 transition group-open:rotate-45">+</span>
                  </summary>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600">{f.answer}</p>
                </details>
              ))}
            </div>
          </Reveal>
        ))}
        <Reveal className="text-center"><ButtonLink href="/contact">Still have a question? Contact us</ButtonLink></Reveal>
      </Container>
    </>
  );
}
