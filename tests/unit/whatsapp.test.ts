import { describe, expect, it } from "vitest";
import { buildWhatsAppLink, normalizeIndianNumber } from "@/lib/whatsapp";

describe("normalizeIndianNumber", () => {
  it("adds 91 to a 10-digit mobile and strips formatting", () => {
    expect(normalizeIndianNumber("98765 43210")).toBe("919876543210");
    expect(normalizeIndianNumber("+91-98765-43210")).toBe("919876543210");
    expect(normalizeIndianNumber("919876543210")).toBe("919876543210");
    expect(normalizeIndianNumber("098765 43210")).toBe("919876543210");
  });
  it("returns empty string for invalid input", () => {
    expect(normalizeIndianNumber("")).toBe("");
    expect(normalizeIndianNumber("12345")).toBe("");
  });
});

describe("buildWhatsAppLink", () => {
  it("builds a wa.me link with an encoded message", () => {
    expect(buildWhatsAppLink("98765 43210", "Hi & hello?")).toBe("https://wa.me/919876543210?text=Hi%20%26%20hello%3F");
  });
});
