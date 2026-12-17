import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHero } from "@/components/ui/page-hero";
import { Container } from "@/components/ui/container";
import { Reveal, Stagger, StaggerItem } from "@/components/motion/motion";
import { EmptyState } from "@/components/ui/empty-state";
import { ButtonLink } from "@/components/ui/button";
import { CourseCard } from "@/components/features/public/course-card";
import { getExamCategory, listCourses, listExamCategories } from "@/lib/content/catalog";
import { buildMetadata } from "@/lib/seo";

const PLACEHOLDER = "__placeholder__";

// Blocking route: the page must resolve the slug before responding so unknown slugs return a real 404 status.
export const instant = false;

export async function generateStaticParams() {
  const categories = await listExamCategories();
  return categories.length > 0 ? categories.map((c) => ({ slug: c.slug })) : [{ slug: PLACEHOLDER }];
}

export async function generateMetadata({ params }: PageProps<"/exams/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const cat = slug === PLACEHOLDER ? null : await getExamCategory(slug);
  if (!cat) return buildMetadata({ title: "Examination not found", path: `/exams/${slug}`, noIndex: true });
  return buildMetadata({ title: `${cat.name} Coaching`, description: cat.description, path: `/exams/${cat.slug}` });
}

export default async function ExamCategoryPage({ params }: PageProps<"/exams/[slug]">) {
  const { slug } = await params;
  const cat = slug === PLACEHOLDER ? null : await getExamCategory(slug);
  if (!cat) notFound();
  const courses = await listCourses({ categorySlug: cat.slug });

  return (
    <>
      <PageHero eyebrow="Examination" title={cat.name} description={cat.description} />
      <Container className="py-14">
        <Reveal><h2 className="text-2xl font-bold">Courses for {cat.shortName}</h2></Reveal>
        {courses.length === 0 ? (
          <div className="mt-6">
            <EmptyState
              title="New batches are coming soon"
              description={`Send us an enquiry and we will tell you as soon as ${cat.shortName} batches open.`}
              action={<ButtonLink href="/contact">Send an enquiry</ButtonLink>}
            />
          </div>
        ) : (
          <Stagger className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {courses.map((c) => <StaggerItem key={c.id} className="h-full"><CourseCard course={c} /></StaggerItem>)}
          </Stagger>
        )}
        <Reveal from="scale" className="hero-backdrop mt-14 rounded-2xl p-8 text-white sm:flex sm:items-center sm:justify-between">
          <div data-surface="dark" className="contents">
          <div>
            <h2 className="text-xl font-bold text-white">Not sure which course is right for you?</h2>
            <p className="mt-1 text-navy-100">Our team will help you choose based on your target year and preparation level.</p>
          </div>
          <ButtonLink href="/contact" className="mt-4 sm:mt-0">Talk to us</ButtonLink>
          </div>
        </Reveal>
      </Container>
    </>
  );
}
