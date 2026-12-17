import { describe, expect, it } from "vitest";
import { daysBefore, indiaDay, startOfIndiaDay } from "@/lib/jobs/day";

describe("India-time days", () => {
  it("rolls over at midnight in India, not UTC", () => {
    expect(indiaDay(new Date("2026-12-17T18:29:00Z"))).toBe("2026-12-17");
    expect(indiaDay(new Date("2026-12-17T18:30:00Z"))).toBe("2026-12-18");
    expect(startOfIndiaDay(new Date("2026-12-17T20:00:00Z")).toISOString()).toBe("2026-12-17T18:30:00.000Z");
    expect(startOfIndiaDay(new Date("2026-12-17T10:00:00Z")).toISOString()).toBe("2026-12-16T18:30:00.000Z");
  });
  it("counts days back across months", () => {
    expect(daysBefore("2027-01-05", 30)).toBe("2026-12-06");
  });
});
