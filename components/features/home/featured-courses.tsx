import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { SectionTitle } from "@/components/public-ui/heading";
import { CourseCard } from "@/components/features/public/course-card";
import { cn } from "@/lib/utils";
import type { CourseSummary } from "@/lib/content/types";
import { Stagger, StaggerItem } from "@/components/motion/motion";

export function FeaturedCourses({ courses }: { courses: CourseSummary[] }) {
  if (courses.length === 0) return null;
  return (
    <section className="bg-mist py-20 sm:py-28">
      <Container>
        <SectionTitle
          title="Featured courses"
          description="Live classes, study material and online tests in one course, with access for the whole validity period."
          action={<ButtonLink href="/courses" variant="secondary" className="rounded-xl">View all courses</ButtonLink>}
        />
        <Stagger className={cn("mt-12 grid gap-5 sm:grid-cols-2", courses.length > 2 && "lg:grid-cols-3")}>
          {courses.map((c) => <StaggerItem key={c.id} className="h-full"><CourseCard course={c} /></StaggerItem>)}
        </Stagger>
      </Container>
    </section>
  );
}
