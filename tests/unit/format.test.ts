import { describe, expect, it } from "vitest";
import { discountPercent, formatDate, formatINR, formatValidity } from "@/lib/format";

describe("formatINR", () => {
  it("formats whole rupees in Indian grouping with no decimals", () => {
    expect(formatINR(4999)).toBe("₹4,999");
    expect(formatINR(125000)).toBe("₹1,25,000");
  });
});

describe("discountPercent", () => {
  it("returns the rounded percentage saved", () => {
    expect(discountPercent(7999, 9999)).toBe(20);
  });
  it("returns null when there is no MRP or no saving", () => {
    expect(discountPercent(4999, null)).toBeNull();
    expect(discountPercent(4999, 4999)).toBeNull();
    expect(discountPercent(4999, 3000)).toBeNull();
  });
});

describe("formatValidity", () => {
  it("speaks in years for multiples of 365", () => {
    expect(formatValidity(365)).toBe("1 year access");
    expect(formatValidity(730)).toBe("2 years access");
  });
  it("falls back to days", () => {
    expect(formatValidity(180)).toBe("180 days access");
  });
});

describe("formatDate", () => {
  it("formats in Asia/Kolkata as day month year", () => {
    expect(formatDate("2027-01-14T20:00:00.000Z")).toBe("15 Jan 2027");
  });
});
