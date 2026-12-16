import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { SectionHeading } from "@/components/ui/section-heading";
import { FreeResourceCard } from "@/components/features/public/free-resource-card";
import type { FreeResourceItem } from "@/lib/content/types";

export function FreeResourcesPreview({ resources }: { resources: FreeResourceItem[] }) {
  if (resources.length === 0) return null;
  return (
    <section className="py-16 sm:py-24">
      <Container>
        <SectionHeading eyebrow="Try before you enrol" title="Free resources" description="Demo lectures, sample tests and notes, free for everyone." />
        <div className="mt-10 grid gap-5 md:grid-cols-2">
          {resources.map((r) => <FreeResourceCard key={r.id} r={r} />)}
        </div>
        <div className="mt-10 text-center"><ButtonLink href="/free-resources" variant="outline">All free resources</ButtonLink></div>
      </Container>
    </section>
  );
}
