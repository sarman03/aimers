import { afterEach, describe, expect, it } from "vitest";
import { absoluteUrl, buildMetadata, courseJsonLd, faqJsonLd } from "@/lib/seo";

const original = process.env.NEXT_PUBLIC_SITE_URL;
afterEach(() => { process.env.NEXT_PUBLIC_SITE_URL = original; });

describe("seo", () => {
  it("builds absolute URLs without double slashes", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://aimers.in/";
    expect(absoluteUrl("/courses")).toBe("https://aimers.in/courses");
    expect(absoluteUrl("faq")).toBe("https://aimers.in/faq");
  });

  it("builds page metadata with brand suffix and canonical", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://aimers.in";
    const m = buildMetadata({ title: "Courses", description: "All courses", path: "/courses" });
    expect(m.title).toEqual({ absolute: "Courses | Aimers by Armaan Sood" });
    expect(m.alternates?.canonical).toBe("https://aimers.in/courses");
    expect(m.robots).toBeUndefined();
    expect(buildMetadata({ path: "/x", noIndex: true }).robots).toEqual({ index: false, follow: false });
  });

  it("builds Course and FAQPage structured data", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://aimers.in";
    type CourseLd = { "@type": string; offers: { price: number; priceCurrency: string } };
    type FaqLd = { mainEntity: { acceptedAnswer: { text: string } }[] };
    const c = courseJsonLd({ title: "T", description: "D", slug: "t", price: 4999, isFree: false }) as CourseLd;
    expect(c["@type"]).toBe("Course");
    expect(c.offers.price).toBe(4999);
    expect(c.offers.priceCurrency).toBe("INR");
    const f = faqJsonLd([{ question: "Q", answer: "A" }]) as FaqLd;
    expect(f.mainEntity[0]!.acceptedAnswer.text).toBe("A");
  });
});
