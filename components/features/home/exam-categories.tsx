import { Container } from "@/components/ui/container";
import { Reveal, Stagger, StaggerItem } from "@/components/motion/motion";
import { SectionHeading } from "@/components/ui/section-heading";
import { CategoryCard } from "@/components/features/public/category-card";
import type { ExamCategorySummary } from "@/lib/content/types";

export function ExamCategories({ categories }: { categories: ExamCategorySummary[] }) {
  return (
    <section className="py-16 sm:py-24">
      <Container>
        <Reveal><SectionHeading eyebrow="What we teach" title="Courses & examinations" description="Choose your examination to see the courses, batches and resources available." /></Reveal>
        <Stagger className="mt-10 grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-4">
          {categories.map((c) => <StaggerItem key={c.id} className="h-full"><CategoryCard category={c} /></StaggerItem>)}
        </Stagger>
      </Container>
    </section>
  );
}
