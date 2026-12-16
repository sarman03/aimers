import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { TestimonialCard } from "@/components/features/public/testimonial-card";
import type { TestimonialItem } from "@/lib/content/types";

export function ResultsPreview({ testimonials }: { testimonials: TestimonialItem[] }) {
  if (testimonials.length === 0) return null;
  return (
    <section className="bg-gold-50/60 py-16 sm:py-20">
      <Container>
        <SectionHeading eyebrow="Success stories" title="Results & student stories" />
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {testimonials.map((t) => <TestimonialCard key={t.id} t={t} />)}
        </div>
        <div className="mt-10 text-center"><ButtonLink href="/results" variant="outline">See all results</ButtonLink></div>
      </Container>
    </section>
  );
}
