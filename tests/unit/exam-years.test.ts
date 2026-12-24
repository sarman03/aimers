import { describe, expect, it } from "vitest";
import { examYears } from "@/lib/exam-years";

describe("examYears", () => {
  it.each([
    [new Date(2026, 11, 25), 2027],
    [new Date(2027, 0, 1), 2027],
    [new Date(2027, 6, 31), 2027],
    [new Date(2027, 7, 1), 2028],
  ])("on %s starts on %i", (now, expected) => {
    const { years, defaultYear } = examYears(now);
    expect(defaultYear).toBe(expected);
    expect(years).toContain(expected);
    expect(years[0]).toBe(now.getFullYear());
  });
});
