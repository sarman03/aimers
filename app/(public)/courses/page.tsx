import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ExamIcon } from "@/components/features/public/exam-icon";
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
      <PageHero title="All courses" description="Pick your examination and find the course and batch that suits you." crumbs={[{ label: "Courses" }]} />
      <Container className="py-12 sm:py-16">
        <nav aria-label="Examinations" className="sticky top-16 z-30 -mx-4 flex gap-2 overflow-x-auto bg-white/90 px-4 py-3 backdrop-blur [scrollbar-width:none] sm:static sm:mx-0 sm:flex-wrap sm:bg-transparent sm:px-0 sm:py-0 sm:backdrop-blur-none">
          {categories.map((c) => (
            <Link key={c.id} href={`#${c.slug}`} className="group inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-white py-1.5 pl-2 pr-4 text-sm font-semibold text-navy-900 ring-1 ring-inset ring-navy-100 transition hover:ring-gold-300">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-navy-900 text-gold-200 transition group-hover:bg-gold-400 group-hover:text-night"><ExamIcon slug={c.slug} className="h-4 w-4" /></span>
              {c.shortName}
            </Link>
          ))}
        </nav>
        {courses.length === 0 && (
          <div className="mt-10"><EmptyState title="Courses are being added" description="New courses will be published here shortly." action={<ButtonLink href="/contact" variant="cta">Ask us about courses</ButtonLink>} /></div>
        )}
        {categories.map((cat) => {
          const items = courses.filter((c) => c.category.slug === cat.slug);
          if (items.length === 0) return null;
          return (
            <section key={cat.id} id={cat.slug} className="mt-14 scroll-mt-36 sm:scroll-mt-24">
              <Reveal className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
                <h2 className="font-display text-2xl font-bold text-navy-900 sm:text-3xl">{cat.name}</h2>
                <Link href={`/exams/${cat.slug}`} className="inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-semibold text-gold-700 underline-offset-4 hover:underline">About this exam <ArrowRight aria-hidden className="h-4 w-4" /></Link>
              </Reveal>
              <Stagger className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((c) => <StaggerItem key={c.id} className="h-full"><CourseCard course={c} /></StaggerItem>)}
              </Stagger>
            </section>
          );
        })}
      </Container>
    </>
  );
}
