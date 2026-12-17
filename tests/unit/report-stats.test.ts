import { describe, expect, it } from "vitest";
import { accuracy, distribution, mean, mergeTallies, percentOf } from "@/lib/reports/stats";

describe("report stats", () => {
  it("works out score percentages, including negative scores", () => {
    expect(percentOf(7, 20)).toBe(35);
    expect(percentOf(-2, 20)).toBe(-10);
    expect(percentOf(1, 3)).toBe(33.33);
    expect(percentOf(5, 0)).toBe(0);
  });

  it("measures accuracy over answered questions only", () => {
    expect(accuracy({ correct: 3, incorrect: 1 })).toBe(75);
    expect(accuracy({ correct: 0, incorrect: 0 })).toBeNull();
  });

  it("averages, ignoring nothing to average", () => {
    expect(mean([40, 50, 60])).toBe(50);
    expect(mean([1, 2])).toBe(1.5);
    expect(mean([])).toBeNull();
  });

  it("puts scores in ten buckets; negatives in the first, 100 in the last", () => {
    const d = distribution([-5, 0, 9.99, 10, 55, 99, 100]);
    expect(d).toHaveLength(10);
    expect(d[0]).toMatchObject({ label: "0–10", from: 0, to: 10, count: 3 });
    expect(d[1].count).toBe(1);
    expect(d[5].count).toBe(1);
    expect(d[9]).toMatchObject({ label: "90–100", count: 2 });
  });

  it("adds tallies by key", () => {
    const m = mergeTallies([
      { key: "bio", correct: 2, incorrect: 1, unanswered: 0 },
      { key: "bio", correct: 1, incorrect: 0, unanswered: 2 },
      { key: "chem", correct: 0, incorrect: 1, unanswered: 0 },
    ]);
    expect(m.get("bio")).toEqual({ correct: 3, incorrect: 1, unanswered: 2 });
    expect(m.get("chem")).toEqual({ correct: 0, incorrect: 1, unanswered: 0 });
  });
});
