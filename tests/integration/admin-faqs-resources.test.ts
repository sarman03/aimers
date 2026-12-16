import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { AuditLog, Faq, FreeResource } from "@/lib/db/models";
import { FieldError } from "@/lib/admin/errors";
import { createFaq, deleteFaq, faqSchema, listFaqsAdmin, updateFaq } from "@/lib/admin/content/faqs";
import { createFreeResource, deleteFreeResource, freeResourceSchema, listFreeResourcesAdmin, updateFreeResource } from "@/lib/admin/content/free-resources";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const actor = { id: new mongoose.Types.ObjectId().toString(), role: "admin" as const };

describe("FAQs", () => {
  it("creates with a default category, rejects duplicate questions, updates and deletes", async () => {
    const id = await createFaq(faqSchema.parse({ question: "Are classes recorded?", answer: "Not yet.", category: "", isPublished: "on" }), actor);
    expect(await listFaqsAdmin()).toMatchObject([{ id, category: "General", isPublished: true }]);
    await expect(createFaq(faqSchema.parse({ question: "Are classes recorded?", answer: "x" }), actor)).rejects.toBeInstanceOf(FieldError);
    await updateFaq(id, faqSchema.parse({ question: "Are classes recorded?", answer: "In phase 2.", category: "Classes" }), actor);
    expect(await Faq.findById(id).lean()).toMatchObject({ answer: "In phase 2.", category: "Classes", isPublished: false });
    await deleteFaq(id, actor);
    expect(await AuditLog.countDocuments({ targetType: "faq" })).toBe(3);
  });
});

describe("free resources", () => {
  it("accepts only safe links and known types", async () => {
    expect(freeResourceSchema.safeParse({ type: "notes", title: "T", url: "javascript:alert(1)" }).success).toBe(false);
    expect(freeResourceSchema.safeParse({ type: "podcast", title: "T", url: "/x" }).success).toBe(false);
    const id = await createFreeResource(freeResourceSchema.parse({ type: "demo_lecture", title: "Cell biology demo", url: "https://youtu.be/abc", isPublished: "on" }), actor);
    await updateFreeResource(id, freeResourceSchema.parse({ type: "demo_lecture", title: "Cell biology demo 2", url: "https://youtu.be/abc", order: "2" }), actor);
    expect(await listFreeResourcesAdmin()).toMatchObject([{ id, title: "Cell biology demo 2", order: 2, isPublished: false }]);
    await deleteFreeResource(id, actor);
    expect(await FreeResource.countDocuments()).toBe(0);
  });
});
