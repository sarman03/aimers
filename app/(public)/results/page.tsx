import type { Metadata } from "next";
import { RankRow, ReviewCard } from "@/components/features/public/review-card";
import { SectionTitle } from "@/components/public-ui/heading";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHero } from "@/components/ui/page-hero";
import { listTestimonials } from "@/lib/content/people";
import { groupReviews } from "@/lib/content/reviews";
import { buildMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const reviews = await listTestimonials();
  return buildMetadata({ title: "Student Results", description: "Ranks and messages from students who prepared with Aimers by Armaan Sood.", path: "/results", noIndex: reviews.length === 0 });
}

export default async function ResultsPage() {
  const { lead, rankCards, ranksOnly, messages } = groupReviews(await listTestimonials());
  const empty = !lead && ranksOnly.length === 0 && messages.length === 0;
  const grid = "mt-10 columns-1 gap-5 md:columns-2 lg:columns-3 [&>*]:mb-5 [&>*]:break-inside-avoid";
  return (
    <>
      <PageHero title="Student results" description="Messages our students sent us, some shortened." crumbs={[{ label: "Results" }]} />
      <section className="bg-mist py-16 sm:py-24">
        <Container>
          {empty && <EmptyState title="Results are on their way" description="We're asking students before we share their results here." action={<ButtonLink href="/courses">See our courses</ButtonLink>} />}
          {(lead || ranksOnly.length > 0) && (
            <>
              <SectionTitle title="Ranks" />
              <div className={grid}>
                {lead && <div><ReviewCard t={lead} lead /></div>}
                {rankCards.map((t) => <div key={t.id}><ReviewCard t={t} /></div>)}
              </div>
              <RankRow items={ranksOnly} />
            </>
          )}
          {messages.length > 0 && (
            <>
              <SectionTitle title="What students told us" className={lead || ranksOnly.length > 0 ? "mt-20" : undefined} />
              <div className={grid}>{messages.map((t) => <div key={t.id}><ReviewCard t={t} /></div>)}</div>
            </>
          )}
        </Container>
      </section>
    </>
  );
}
