import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { SectionTitle } from "@/components/public-ui/heading";
import { FacultyCard } from "@/components/features/public/faculty-card";
import type { FacultySummary } from "@/lib/content/types";
import { Stagger, StaggerItem } from "@/components/motion/motion";

/** The rest of the teaching team. The founder already has the About section, so this shows only when there are others. */
export function FacultyPreview({ faculty }: { faculty: FacultySummary[] }) {
  if (faculty.length === 0) return null;
  return (
    <section className="bg-mist py-20 sm:py-28">
      <Container>
        <SectionTitle title="Meet our faculty" action={<ButtonLink href="/about#faculty" variant="outline" className="rounded-xl">View all faculty</ButtonLink>} />
        <Stagger className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {faculty.map((f) => <StaggerItem key={f.id} className="h-full"><FacultyCard faculty={f} /></StaggerItem>)}
        </Stagger>
      </Container>
    </section>
  );
}
