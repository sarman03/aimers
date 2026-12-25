import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHero } from "@/components/ui/page-hero";
import { Container } from "@/components/ui/container";
import { Reveal, Stagger, StaggerItem } from "@/components/motion/motion";
import { ExamIcon } from "@/components/features/public/exam-icon";
import { EmptyState } from "@/components/ui/empty-state";
import { ButtonLink } from "@/components/ui/button";
import { CourseCard } from "@/components/features/public/course-card";
import { TestSeriesCard } from "@/components/features/public/test-series-card";
import { listTestSeries } from "@/lib/content/test-series";
import { getExamCategory, listCourses, listExamCategories } from "@/lib/content/catalog";
import { listFreeVideos } from "@/lib/content/resources";
import { VideoCard } from "@/components/features/videos/video-card";
import { SectionTitle } from "@/components/public-ui/heading";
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
  const [courses, series, videos] = await Promise.all([listCourses({ categorySlug: cat.slug }), listTestSeries({ categorySlug: cat.slug }), listFreeVideos({ examSlug: cat.slug })]);

  return (
    <>
      <PageHero
        title={cat.name}
        description={cat.description}
        crumbs={[{ label: "Courses", href: "/courses" }, { label: cat.shortName }]}
        media={
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gold-300/15 text-gold-200 ring-1 ring-inset ring-gold-300/30 sm:h-20 sm:w-20">
            <ExamIcon slug={cat.slug} className="h-8 w-8 sm:h-10 sm:w-10" />
          </span>
        }
      />
      <Container className="py-16 sm:py-20">
        <Reveal><h2 className="font-display text-3xl font-bold text-navy-900 sm:text-[2.4rem]">Courses for {cat.shortName}</h2></Reveal>
        {courses.length === 0 ? (
          <div className="mt-6">
            <EmptyState
              title="New batches are coming soon"
              description={`Send us an enquiry and we will tell you as soon as ${cat.shortName} batches open.`}
              action={<ButtonLink href="/contact" variant="cta">Send an enquiry</ButtonLink>}
            />
          </div>
        ) : (
          <Stagger className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {courses.map((c) => <StaggerItem key={c.id} className="h-full"><CourseCard course={c} /></StaggerItem>)}
          </Stagger>
        )}
        {series.length > 0 && (
          <section className="mt-16">
            <SectionTitle title="Only want the tests?" description={`Take the ${cat.shortName} test series on its own, without the classes.`} />
            <Stagger className="mt-8 grid gap-5 md:grid-cols-2">
              {series.map((s) => <StaggerItem key={s.id} className="h-full"><TestSeriesCard s={s} /></StaggerItem>)}
            </Stagger>
          </section>
        )}
      </Container>
      {videos.length > 0 && (
        <section className="bg-mist py-16 sm:py-20">
          <Container>
            <SectionTitle title={`Free videos for ${cat.shortName}`} description="Watch these before you decide. No account needed." action={<ButtonLink href="/free-resources" variant="outline">All free resources</ButtonLink>} />
            <Stagger className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {videos.slice(0, 6).map((v) => <StaggerItem key={v.id} className="h-full"><VideoCard video={v} showExam={false} /></StaggerItem>)}
            </Stagger>
          </Container>
        </section>
      )}
    </>
  );
}
