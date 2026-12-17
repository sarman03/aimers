import { Plus } from "lucide-react";
import { PageHero } from "@/components/ui/page-hero";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { Reveal, Stagger, StaggerItem } from "@/components/motion/motion";
import { JsonLd } from "@/components/seo/json-ld";
import { listFaqs } from "@/lib/content/resources";
import { buildMetadata, faqJsonLd } from "@/lib/seo";

export const metadata = buildMetadata({ title: "FAQ", description: "Answers to common questions about admissions, courses, payments and classes.", path: "/faq" });

const anchor = (s: string) => `faq-${s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}`;

export default async function FaqPage() {
  const faqs = await listFaqs();
  const categories = [...new Set(faqs.map((f) => f.category))];
  return (
    <>
      {faqs.length > 0 && <JsonLd data={faqJsonLd(faqs)} />}
      <PageHero title="Frequently asked questions" description="Can't find your answer? Message us on WhatsApp or send an enquiry." crumbs={[{ label: "FAQ" }]} />
      <Container className="py-16 sm:py-20">
        {faqs.length === 0 && <EmptyState title="FAQs are being added" />}
        {faqs.length > 0 && (
          <div className="grid gap-10 lg:grid-cols-[16rem_1fr] lg:gap-16">
            {categories.length > 1 && (
              <nav aria-label="FAQ topics" className="lg:sticky lg:top-28 lg:self-start">
                <p className="font-display text-lg font-semibold text-navy-900">Topics</p>
                <ul className="mt-3 flex flex-wrap gap-2 lg:flex-col lg:gap-1">
                  {categories.map((cat) => (
                    <li key={cat}>
                      <a href={`#${anchor(cat)}`} className="inline-flex min-h-11 items-center rounded-full px-4 text-[15px] font-medium text-slate-600 ring-1 ring-inset ring-navy-100 transition hover:bg-mist hover:text-navy-900 lg:w-full lg:rounded-xl lg:ring-0">
                        {cat}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            )}
            <div className={categories.length > 1 ? "" : "lg:col-span-2 lg:mx-auto lg:w-full lg:max-w-3xl"}>
              {categories.map((cat) => (
                <section key={cat} id={anchor(cat)} className="mb-12 scroll-mt-28 last:mb-0">
                  <Reveal><h2 className="font-display text-2xl font-bold text-navy-900 sm:text-3xl">{cat}</h2></Reveal>
                  <Stagger step={0.05} className="mt-5 divide-y divide-navy-100 rounded-[20px] bg-white px-5 ring-1 ring-inset ring-navy-100 sm:px-7">
                    {faqs.filter((f) => f.category === cat).map((f) => (
                      <StaggerItem key={f.id}>
                        <details className="group py-1">
                          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 font-display text-lg font-semibold text-navy-900 [&::-webkit-details-marker]:hidden">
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
                </section>
              ))}
            </div>
          </div>
        )}
      </Container>
    </>
  );
}
