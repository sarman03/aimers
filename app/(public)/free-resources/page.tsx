import { PageHero } from "@/components/ui/page-hero";
import { Container } from "@/components/ui/container";
import { SectionTitle } from "@/components/public-ui/heading";
import { EmptyState } from "@/components/ui/empty-state";
import { ButtonLink } from "@/components/ui/button";
import { Reveal, Stagger, StaggerItem } from "@/components/motion/motion";
import { FreeResourceCard } from "@/components/features/public/free-resource-card";
import { SubscribeLink } from "@/components/features/videos/subscribe-link";
import { VideoCard } from "@/components/features/videos/video-card";
import { getSiteContent } from "@/lib/content/site-content";
import { VIDEO_GROUPS } from "@/lib/content/videos";
import { listFreeResources, listFreeVideos } from "@/lib/content/resources";
import type { FreeResourceType } from "@/lib/content/types";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: "Free Resources", description: "Free guidance videos, sample papers and notes for PAU CET, BSET and PPMET from Aimers.", path: "/free-resources" });

const SECTIONS: { type: FreeResourceType; heading: string }[] = [
  { type: "demo_lecture", heading: "Demo lectures" },
  { type: "sample_test", heading: "Sample tests" },
  { type: "notes", heading: "Free notes" },
  { type: "article", heading: "Articles" },
];

export default async function FreeResourcesPage() {
  const [resources, videos, social] = await Promise.all([listFreeResources(), listFreeVideos(), getSiteContent("social")]);
  const groups = VIDEO_GROUPS.map((g) => ({ ...g, items: videos.filter((v) => v.group === g.value) })).filter((g) => g.items.length > 0);
  return (
    <>
      <PageHero title="Free resources" description="Guidance videos, papers and notes, free for everyone. No account needed." />
      <Container className="py-16 sm:py-20">
        {resources.length + videos.length === 0 ? (
          <EmptyState title="Free resources are coming soon" description="Videos, sample tests and notes will be added here shortly." action={<ButtonLink href="/courses" variant="cta">Explore courses</ButtonLink>} />
        ) : (
          <>
          {groups.map((g) => {
            // Links to the one exam's courses when the whole group is about it.
            const exam = g.items.every((v) => v.exam && v.exam.slug === g.items[0].exam?.slug) ? g.items[0].exam : null;
            return (
              <section key={g.value} className="mb-16 last:mb-0">
                <SectionTitle
                  title={g.label}
                  description={g.description}
                  action={<ButtonLink href={exam ? `/exams/${exam.slug}` : "/courses"} variant="outline">{exam ? `See ${exam.name} courses` : "See our courses"}</ButtonLink>}
                />
                <Stagger className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {g.items.map((v) => <StaggerItem key={v.id} className="h-full"><VideoCard video={v} /></StaggerItem>)}
                </Stagger>
              </section>
            );
          })}
          {videos.length > 0 && social.youtube && (
            <div className="mb-16 flex flex-wrap items-center gap-4 last:mb-0"><p className="text-lg font-semibold text-navy-900">New videos come out on our YouTube channel.</p><SubscribeLink channel={social.youtube} /></div>
          )}
          {SECTIONS.map(({ type, heading }) => {
            const items = resources.filter((r) => r.type === type);
            if (items.length === 0) return null;
            return (
              <section key={type} className="mb-14 last:mb-0">
                <Reveal><h2 className="font-display text-2xl font-bold text-navy-900 sm:text-3xl">{heading}</h2></Reveal>
                <Stagger className="mt-6 grid gap-4 md:grid-cols-2">
                  {items.map((r) => <StaggerItem key={r.id} className="h-full"><FreeResourceCard r={r} /></StaggerItem>)}
                </Stagger>
              </section>
            );
          })}
          </>
        )}
      </Container>
    </>
  );
}
