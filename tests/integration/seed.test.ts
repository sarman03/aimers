import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Batch, Course, ExamCategory, SiteContent, Testimonial } from "@/lib/db/models";
import { seed } from "@/lib/seed/seed";
import { getSiteContent } from "@/lib/content/site-content";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

describe("seed", () => {
  it("creates the four exam categories, courses with open batches, FAQs and site content", async () => {
    const summary = await seed();
    expect(summary.categories).toBe(4);
    expect(summary.courses).toBe(2);
    expect((await ExamCategory.find().lean()).map((c) => c.slug).sort()).toEqual(
      ["agriculture-exams", "pau-cet", "ppmet", "university-entrance"],
    );
    // Only the two exams with courses are public.
    expect((await ExamCategory.find({ isPublished: true }).sort({ order: 1 }).lean()).map((c) => c.name)).toEqual(["PAU CET & BSET", "PPMET & Nursing"]);
    expect(await Batch.countDocuments({ isOpenForEnrolment: true })).toBe(2);
    expect(summary.faqs).toBeGreaterThanOrEqual(6);
    expect(summary.siteContent).toBe(7);
  });

  it("never creates testimonials (no fabricated social proof)", async () => {
    await seed();
    expect(await Testimonial.countDocuments()).toBe(0);
  });

  it("is idempotent", async () => {
    await seed();
    const again = await seed();
    expect(again.courses).toBe(2);
    expect(await Course.countDocuments()).toBe(2);
    expect(await Batch.countDocuments()).toBe(2);
  });

  it("does not overwrite content edited after seeding", async () => {
    await seed();
    await SiteContent.updateOne({ key: "hero" }, { $set: { "data.headline": "Edited by admin" } });
    await Course.updateOne({ slug: "ppmet-complete-course-2027" }, { $set: { price: 1234 } });
    await seed();
    expect((await getSiteContent("hero")).headline).toBe("Edited by admin");
    expect((await Course.findOne({ slug: "ppmet-complete-course-2027" }).lean())!.price).toBe(1234);
  });

  it("applies contact and WhatsApp options on first creation", async () => {
    await seed({ whatsappNumber: "919876543210", contactPhone: "+91 98765 43210", contactEmail: "hello@example.com" });
    expect((await getSiteContent("whatsapp")).number).toBe("919876543210");
    expect((await getSiteContent("contact")).email).toBe("hello@example.com");
  });
});
