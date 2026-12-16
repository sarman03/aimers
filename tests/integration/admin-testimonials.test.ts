import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { AuditLog, Testimonial } from "@/lib/db/models";
import { createTestimonial, deleteTestimonial, listTestimonialsAdmin, testimonialSchema, updateTestimonial } from "@/lib/admin/content/testimonials";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const actor = { id: new mongoose.Types.ObjectId().toString(), role: "admin" as const };
const input = (over: Record<string, unknown> = {}) =>
  testimonialSchema.parse({ studentName: "Harpreet Kaur", exam: "PAU CET", year: "2026", achievement: "Rank 12", quote: "The tests helped a lot.", consentRecorded: "on", isPublished: "on", order: "", ...over });

describe("testimonials", () => {
  it("cannot be published without recorded consent", () => {
    const r = testimonialSchema.safeParse({ studentName: "A", exam: "PAU CET", year: "2026", quote: "Q", isPublished: "on" });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].path).toEqual(["consentRecorded"]);
    expect(testimonialSchema.safeParse({ studentName: "A", exam: "PAU CET", year: "1999", quote: "Q" }).success).toBe(false);
  });

  it("creates, updates, lists and deletes with audit", async () => {
    const id = await createTestimonial(input(), "/media/aaaaaaaaaaaaaaaaaaaaaaaa", actor);
    await updateTestimonial(id, input({ achievement: "Rank 9", isPublished: undefined }), null, actor);
    expect(await listTestimonialsAdmin()).toMatchObject([{ id, achievement: "Rank 9", isPublished: false, photo: null, year: 2026 }]);
    await deleteTestimonial(id, actor);
    expect(await Testimonial.countDocuments()).toBe(0);
    expect(await AuditLog.countDocuments({ targetType: "testimonial" })).toBe(3);
  });
});
