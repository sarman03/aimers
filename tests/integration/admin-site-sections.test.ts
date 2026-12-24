import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { AuditLog, SiteContent } from "@/lib/db/models";
import { DEFAULT_SITE_CONTENT } from "@/lib/content/site-content";
import { getSiteSectionAdmin, saveSiteSection, SECTION_SCHEMAS } from "@/lib/admin/content/site-sections";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const actor = { id: new mongoose.Types.ObjectId().toString(), role: "admin" as const };

describe("site section schemas", () => {
  it("shapes the hero exactly like SiteContentMap.hero", () => {
    expect(
      SECTION_SCHEMAS.hero.parse({
        eyebrow: "Aimers", headline: "Crack PAU CET", description: "Live classes and tests.", dates: "Launch: 29 December 2026", audience: "",
        primaryLabel: "Explore Courses", primaryHref: "/courses", secondaryLabel: "Talk to us", secondaryHref: "https://wa.me/919876543210",
        highlights: "Live classes\n\nWeekly tests",
      }),
    ).toEqual({
      eyebrow: "Aimers", headline: "Crack PAU CET", description: "Live classes and tests.", dates: "Launch: 29 December 2026", audience: "",
      primaryCta: { label: "Explore Courses", href: "/courses" }, secondaryCta: { label: "Talk to us", href: "https://wa.me/919876543210" },
      highlights: ["Live classes", "Weekly tests"],
    });
    expect(SECTION_SCHEMAS.hero.safeParse({ headline: "x", description: "y", primaryLabel: "a", primaryHref: "javascript:alert(1)", secondaryLabel: "b", secondaryHref: "/x" }).success).toBe(false);
  });

  it("validates the other sections", () => {
    expect(SECTION_SCHEMAS.about.parse({ title: "About", intro: "Intro", sections: "# One\nBody" }).sections).toEqual([{ title: "One", body: "Body" }]);
    expect(SECTION_SCHEMAS.visionMission.safeParse({ vision: "V", mission: "" }).success).toBe(false);
    expect(SECTION_SCHEMAS.whyChoose.parse({ title: "Why", description: "", items: [{ icon: "live", title: "Live", description: "Classes" }] }).items).toHaveLength(1);
    expect(SECTION_SCHEMAS.whyChoose.safeParse({ title: "Why", description: "", items: [{ icon: "rocket", title: "X", description: "Y" }] }).success).toBe(false);
    expect(SECTION_SCHEMAS.contact.safeParse({ phone: "", email: "bad", address: "", hours: "" }).success).toBe(false);
    expect(SECTION_SCHEMAS.social.safeParse({ instagram: "http://insecure.com", youtube: "", facebook: "", telegram: "" }).success).toBe(false);
    const wa = { number: "98765 43210", msg_admission: "a", msg_course: "b", msg_support: "c", msg_general: "d" };
    expect(SECTION_SCHEMAS.whatsapp.parse(wa)).toEqual({ number: "98765 43210", messages: { admission: "a", course: "b", support: "c", general: "d" } });
    expect(SECTION_SCHEMAS.whatsapp.safeParse({ ...wa, number: "12345" }).success).toBe(false);
  });
});

describe("site section service", () => {
  it("falls back to defaults, saves, and audits", async () => {
    expect(await getSiteSectionAdmin("contact")).toEqual(DEFAULT_SITE_CONTENT.contact);
    const contact = { phone: "+91 98765 43210", email: "hello@aimers.in", address: "Ludhiana", hours: "9 to 7" };
    await saveSiteSection("contact", contact, actor);
    await saveSiteSection("contact", { ...contact, hours: "10 to 6" }, actor);
    expect(await getSiteSectionAdmin("contact")).toEqual({ ...contact, hours: "10 to 6" });
    expect(await SiteContent.countDocuments({ key: "contact" })).toBe(1);
    expect(await AuditLog.countDocuments({ action: "site_content.updated", targetId: "contact" })).toBe(2);
  });
});
