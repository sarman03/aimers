import { describe, expect, it } from "vitest";
import { groupReviews } from "@/lib/content/reviews";
import type { TestimonialItem } from "@/lib/content/types";

const item = (id: string, o: Partial<TestimonialItem> = {}): TestimonialItem => ({
  id, studentName: id, photo: null, exam: "BSET", year: 2026, achievement: "", support: "", rank: null, previousRank: null, previousExam: "", quote: "Q", quoteEnglish: "", screenshot: null, ...o,
});

describe("groupReviews", () => {
  it("leads with the biggest improvement story and keeps the admin's order elsewhere", () => {
    const g = groupReviews([item("a", { rank: 15 }), item("b", { rank: 35, previousRank: 1152 }), item("m"), item("c", { rank: 60, quote: "" }), item("d", { rank: 29, quote: "" }), item("e", { rank: 24 })]);
    expect(g.lead?.id).toBe("b");
    expect(g.rankCards.map((t) => t.id)).toEqual(["a", "e"]);
    expect(g.ranksOnly.map((t) => t.id)).toEqual(["d", "c"]);
    expect(g.messages.map((t) => t.id)).toEqual(["m"]);
  });

  it("copes with nothing and with messages only", () => {
    expect(groupReviews([]).lead).toBeNull();
    expect(groupReviews([item("m")])).toMatchObject({ lead: null, messages: [{ id: "m" }] });
  });
});
