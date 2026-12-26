import { describe, expect, it } from "vitest";
import { PATTERNS, isPattern, patternsForExam, patternTotals } from "@/lib/exams/patterns";

describe("exam patterns", () => {
  it("add up to the papers Aimers was given", () => {
    expect(patternTotals("pau-biology")).toEqual({ questions: 200, marks: 200 });
    expect(patternTotals("pau-maths")).toEqual({ questions: 166, marks: 200 });
    expect(patternTotals("ppmet")).toEqual({ questions: 100, marks: 100 });
    expect([PATTERNS["pau-biology"].durationMin, PATTERNS["pau-maths"].durationMin, PATTERNS.ppmet.durationMin]).toEqual([180, 180, 120]);
  });

  it("take marks for wrong answers in PAU papers only, and offer skip in PPMET only", () => {
    const lost = (k: keyof typeof PATTERNS) => PATTERNS[k].sections.map((s) => s.negativeMarks);
    expect(lost("pau-biology")).toEqual([0.25, 0.25, 0.25]);
    expect(lost("pau-maths")).toEqual([0.25, 0.25, 0.5]);
    expect(lost("ppmet")).toEqual([0, 0, 0, 0, 0]);
    expect(Object.values(PATTERNS).map((p) => p.skipOption)).toEqual([false, false, true]);
  });

  it("belong to an exam by its web address", () => {
    expect(patternsForExam("pau-cet")).toEqual(["pau-biology", "pau-maths"]);
    expect(patternsForExam("ppmet")).toEqual(["ppmet"]);
    expect(["university-entrance", "agriculture-exams", ""].flatMap(patternsForExam)).toEqual([]);
  });

  it("knows its own names only", () => {
    expect(["ppmet", "toString", "", null].map(isPattern)).toEqual([true, false, false, false]);
  });
});
