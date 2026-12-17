import Link from "next/link";
import { PageHero } from "@/components/ui/page-hero";
import { Container } from "@/components/ui/container";
import { Reveal, Stagger, StaggerItem } from "@/components/motion/motion";
import { EmptyState } from "@/components/ui/empty-state";
import { ButtonLink } from "@/components/ui/button";
import { CourseCard } from "@/components/features/public/course-card";
import { listCourses, listExamCategories } from "@/lib/content/catalog";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({
  title: "All Courses",
  description: "Online courses for PAU CET, PPMET, university entrance and agriculture competitive examinations.",
  path: "/courses",
});

export default async function CoursesPage() {
  const [categories, courses] = await Promise.all([listExamCategories(), listCourses()]);
  return (
    <>
      <PageHero eyebrow="Courses" title="All courses" description="Pick your examination and find the course and batch that suits you." />
      <Container className="py-14">
        <nav aria-label="Examinations" className="sticky top-16 z-30 -mx-4 flex gap-2 overflow-x-auto bg-white/90 px-4 py-3 backdrop-blur [scrollbar-width:none] sm:static sm:mx-0 sm:flex-wrap sm:bg-transparent sm:px-0 sm:py-0 sm:backdrop-blur-none">
          {categories.map((c) => (
            <Link key={c.id} href={`#${c.slug}`} className="inline-flex min-h-11 items-center rounded-full border border-navy-200 bg-white px-5 text-sm font-semibold text-navy-900 transition-colors hover:border-gold-500 hover:bg-gold-50">
              {c.shortName}
            </Link>
          ))}
        </nav>
        {courses.length === 0 && (
          <div className="mt-10"><EmptyState title="Courses are being added" description="New courses will be published here shortly." action={<ButtonLink href="/contact">Ask us about courses</ButtonLink>} /></div>
        )}
        {categories.map((cat) => {
          const items = courses.filter((c) => c.category.slug === cat.slug);
          if (items.length === 0) return null;
          return (
            <section key={cat.id} id={cat.slug} className="mt-12 scroll-mt-36 sm:scroll-mt-24">
              <Reveal className="flex items-end justify-between gap-4">
                <h2 className="text-2xl font-bold">{cat.name}</h2>
                <Link href={`/exams/${cat.slug}`} className="inline-flex min-h-11 shrink-0 items-center text-sm font-semibold text-gold-700 hover:underline">About this exam →</Link>
              </Reveal>
              <Stagger className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((c) => <StaggerItem key={c.id} className="h-full"><CourseCard course={c} /></StaggerItem>)}
              </Stagger>
            </section>
          );
        })}
      </Container>
    </>
  );
}
