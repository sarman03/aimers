import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { Reveal } from "@/components/motion/motion";
import { SectionHeading } from "@/components/ui/section-heading";
import { FacultyCard } from "@/components/features/public/faculty-card";
import type { FacultySummary } from "@/lib/content/types";

export function FacultyPreview({ faculty }: { faculty: FacultySummary[] }) {
  if (faculty.length === 0) return null;
  return (
    <section className="py-16 sm:py-24">
      <Container>
        <Reveal><SectionHeading eyebrow="Learn from the best" title="Meet our faculty" /></Reveal>
        <Reveal delay={0.1} className="mt-10 flex flex-wrap justify-center gap-6">
          {faculty.map((f) => (
            <div key={f.id} className="w-full sm:w-[calc(50%-12px)] lg:w-[calc(25%-18px)]"><FacultyCard faculty={f} /></div>
          ))}
        </Reveal>
        <div className="mt-10 text-center"><ButtonLink href="/about#faculty" variant="outline">View all faculty</ButtonLink></div>
      </Container>
    </section>
  );
}
