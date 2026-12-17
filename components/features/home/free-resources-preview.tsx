import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { SectionTitle } from "@/components/public-ui/heading";
import { FreeResourceCard } from "@/components/features/public/free-resource-card";
import type { FreeResourceItem } from "@/lib/content/types";

export function FreeResourcesPreview({ resources }: { resources: FreeResourceItem[] }) {
  if (resources.length === 0) return null;
  return (
    <section className="py-20 sm:py-28">
      <Container>
        <SectionTitle
          title="Free resources"
          description="Demo lectures, sample tests and notes, free for everyone. Try them before you enrol."
          action={<ButtonLink href="/free-resources" variant="outline" className="rounded-xl">All free resources</ButtonLink>}
        />
        <div className="mt-12 grid gap-4 md:grid-cols-2">
          {resources.map((r) => <FreeResourceCard key={r.id} r={r} />)}
        </div>
      </Container>
    </section>
  );
}
