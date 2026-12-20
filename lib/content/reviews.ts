import type { TestimonialItem } from "./types";

/**
 * Splits reviews for display. `lead` is the biggest story: the first ranked review that also shows an earlier rank,
 * otherwise the first ranked one. Everything keeps the order set in the admin panel.
 */
export function groupReviews(items: TestimonialItem[]) {
  const ranked = items.filter((t) => t.rank !== null);
  const withWords = ranked.filter((t) => t.quote);
  const lead = withWords.find((t) => t.previousRank !== null) ?? withWords[0] ?? null;
  return {
    lead,
    rankCards: withWords.filter((t) => t !== lead),
    ranksOnly: ranked.filter((t) => !t.quote).sort((a, b) => a.rank! - b.rank!),
    messages: items.filter((t) => t.rank === null),
  };
}
