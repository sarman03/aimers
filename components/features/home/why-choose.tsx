import { Container } from "@/components/ui/container";
import { Reveal } from "@/components/motion/motion";
import { SectionHeading } from "@/components/ui/section-heading";
import { WhyChooseGrid } from "@/components/features/public/why-choose-grid";
import type { SiteContentMap } from "@/lib/content/site-content";

export function WhyChoose({ content }: { content: SiteContentMap["whyChoose"] }) {
  return (
    <section className="py-16 sm:py-24">
      <Container>
        <Reveal><SectionHeading eyebrow="The Aimers advantage" title={content.title} description={content.description} /></Reveal>
        <div className="mt-10"><WhyChooseGrid items={content.items} /></div>
      </Container>
    </section>
  );
}
