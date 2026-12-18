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
    type CourseLd = { "@type": string };
    type FaqLd = { mainEntity: { acceptedAnswer: { text: string } }[] };
    const c = courseJsonLd({ title: "T", description: "D", slug: "t" }) as CourseLd;
    expect(c["@type"]).toBe("Course");
    expect(JSON.stringify(c)).not.toMatch(/price/i); // prices are never published
    const f = faqJsonLd([{ question: "Q", answer: "A" }]) as FaqLd;
    expect(f.mainEntity[0]!.acceptedAnswer.text).toBe("A");
  });
});
