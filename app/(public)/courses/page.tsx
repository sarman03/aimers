import Link from "next/link";
import { PageHero } from "@/components/ui/page-hero";
import { Container } from "@/components/ui/container";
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
        <nav aria-label="Examinations" className="flex flex-wrap gap-2">
          {categories.map((c) => (
            <Link key={c.id} href={`#${c.slug}`} className="rounded-full border border-navy-200 px-4 py-1.5 text-sm font-medium text-navy-900 hover:border-gold-500 hover:bg-gold-50">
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
            <section key={cat.id} id={cat.slug} className="mt-12 scroll-mt-24">
              <div className="flex items-end justify-between gap-4">
                <h2 className="text-2xl font-bold">{cat.name}</h2>
                <Link href={`/exams/${cat.slug}`} className="shrink-0 text-sm font-semibold text-gold-700 hover:underline">About this exam →</Link>
              </div>
              <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((c) => <CourseCard key={c.id} course={c} />)}
              </div>
            </section>
          );
        })}
      </Container>
    </>
  );
}
