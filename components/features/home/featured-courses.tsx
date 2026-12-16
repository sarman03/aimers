import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { CourseCard } from "@/components/features/public/course-card";
import type { CourseSummary } from "@/lib/content/types";

export function FeaturedCourses({ courses }: { courses: CourseSummary[] }) {
  if (courses.length === 0) return null;
  return (
    <section className="bg-navy-50/60 py-16 sm:py-20">
      <Container>
        <SectionHeading eyebrow="Enrol now" title="Featured courses" description="Structured courses with live classes, study material and online tests." />
        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((c) => <CourseCard key={c.id} course={c} />)}
        </div>
        <div className="mt-10 text-center">
          <ButtonLink href="/courses" variant="secondary">View all courses</ButtonLink>
        </div>
      </Container>
    </section>
  );
}
