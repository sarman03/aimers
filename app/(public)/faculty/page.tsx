import { PageHero } from "@/components/ui/page-hero";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { FacultyCard } from "@/components/features/public/faculty-card";
import { listFaculty } from "@/lib/content/people";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: "Our Faculty", description: "Meet the teachers behind Aimers.", path: "/faculty" });

export default async function FacultyPage() {
  const faculty = await listFaculty();
  return (
    <>
      <PageHero eyebrow="Faculty" title="Our faculty" description="Qualified, experienced teachers who know your examination inside out." />
      <Container className="py-14">
        {faculty.length === 0 ? (
          <EmptyState title="Faculty profiles are being added" />
        ) : (
          <div className="flex flex-wrap justify-center gap-6">
            {faculty.map((f) => (
              <div key={f.id} className="w-full sm:w-[calc(50%-12px)] lg:w-[calc(25%-18px)]"><FacultyCard faculty={f} /></div>
            ))}
          </div>
        )}
      </Container>
    </>
  );
}
