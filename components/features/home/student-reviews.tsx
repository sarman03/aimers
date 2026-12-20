import { ButtonLink } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { SectionTitle } from "@/components/public-ui/heading";
import { RankRow, ReviewCard } from "@/components/features/public/review-card";
import { Stagger, StaggerItem } from "@/components/motion/motion";
import { groupReviews } from "@/lib/content/reviews";
import type { TestimonialItem } from "@/lib/content/types";
import { cn } from "@/lib/utils";

/** Homepage reviews. Hidden until at least one review is published with consent. */
export function StudentReviews({ reviews }: { reviews: TestimonialItem[] }) {
  if (reviews.length === 0) return null;
  const { lead, rankCards, ranksOnly, messages } = groupReviews(reviews);
  const beside = rankCards.slice(0, 2);
  const more = [...rankCards.slice(2), ...ranksOnly].sort((a, b) => a.rank! - b.rank!);
  return (
    <section aria-labelledby="reviews-heading" className="bg-mist py-20 sm:py-28">
      <Container>
        <SectionTitle
          id="reviews-heading"
          title="Their results, in their own words"
          description="Messages our students sent us, some shortened."
          action={<ButtonLink href="/results" variant="outline" className="rounded-xl">See all results</ButtonLink>}
        />
        {lead && (
          <Stagger className={cn("mt-12 grid gap-5", beside.length === 2 && "lg:grid-cols-[1.25fr_1fr_1fr]", beside.length === 1 && "lg:grid-cols-[1.25fr_1fr]", beside.length === 0 && "max-w-2xl")}>
            <StaggerItem className="h-full"><ReviewCard t={lead} lead /></StaggerItem>
            {beside.map((t) => <StaggerItem key={t.id} className="h-full"><ReviewCard t={t} /></StaggerItem>)}
          </Stagger>
        )}
        <RankRow items={more} />
        {messages.length > 0 && (
          <Stagger className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {messages.slice(0, 3).map((t) => <StaggerItem key={t.id} className="h-full"><ReviewCard t={t} /></StaggerItem>)}
          </Stagger>
        )}
      </Container>
    </section>
  );
}
