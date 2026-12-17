import { PageHero } from "@/components/ui/page-hero";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { ButtonLink } from "@/components/ui/button";
import { FreeResourceCard } from "@/components/features/public/free-resource-card";
import { listFreeResources } from "@/lib/content/resources";
import type { FreeResourceType } from "@/lib/content/types";
import { buildMetadata } from "@/lib/seo";
import { Reveal, Stagger, StaggerItem } from "@/components/motion/motion";

export const metadata = buildMetadata({ title: "Free Resources", description: "Free demo lectures, sample tests and notes from Aimers.", path: "/free-resources" });

const SECTIONS: { type: FreeResourceType; heading: string }[] = [
  { type: "demo_lecture", heading: "Demo lectures" },
  { type: "sample_test", heading: "Sample tests" },
  { type: "notes", heading: "Free notes" },
  { type: "article", heading: "Articles" },
];

export default async function FreeResourcesPage() {
  const resources = await listFreeResources();
  return (
    <>
      <PageHero eyebrow="Free for everyone" title="Free resources" description="Try our teaching before you enrol: demo lectures, sample tests and free notes." />
      <Container className="py-14">
        {resources.length === 0 ? (
          <EmptyState title="Free resources are coming soon" description="Demo lectures, sample tests and notes will be added here shortly." action={<ButtonLink href="/courses">Explore courses</ButtonLink>} />
        ) : (
          SECTIONS.map(({ type, heading }) => {
            const items = resources.filter((r) => r.type === type);
            if (items.length === 0) return null;
            return (
              <section key={type} className="mb-12">
                <Reveal as="div"><h2 className="text-2xl font-bold">{heading}</h2></Reveal>
                <Stagger className="mt-5 grid gap-5 md:grid-cols-2">
                  {items.map((r) => <StaggerItem key={r.id} className="h-full"><FreeResourceCard r={r} /></StaggerItem>)}
                </Stagger>
              </section>
            );
          })
        )}
      </Container>
    </>
  );
}
