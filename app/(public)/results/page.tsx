import { PageHero } from "@/components/ui/page-hero";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { ButtonLink } from "@/components/ui/button";
import { TestimonialCard } from "@/components/features/public/testimonial-card";
import { listTestimonials } from "@/lib/content/people";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: "Results & Testimonials", description: "Results and stories from Aimers students.", path: "/results" });

export default async function ResultsPage() {
  const testimonials = await listTestimonials();
  return (
    <>
      <PageHero eyebrow="Success stories" title="Results & testimonials" description="Hear from students who prepared with Aimers." />
      <Container className="py-14">
        {testimonials.length === 0 ? (
          <EmptyState
            title="Student results will be published here"
            description="We only publish results and reviews with our students' permission. Check back soon."
            action={<ButtonLink href="/courses">Explore courses</ButtonLink>}
          />
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {testimonials.map((t) => <TestimonialCard key={t.id} t={t} />)}
          </div>
        )}
      </Container>
    </>
  );
}
