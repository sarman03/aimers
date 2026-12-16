import mongoose from "mongoose";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connectDB } from "@/lib/db/connect";
import { Course, ExamCategory } from "@/lib/db/models";
import { startTestDB, stopTestDB } from "../helpers/db";

beforeAll(startTestDB);
afterAll(stopTestDB);

describe("connectDB", () => {
  it("reuses one cached connection", async () => {
    const a = await connectDB();
    const b = await connectDB();
    expect(a).toBe(b);
    expect(mongoose.connection.readyState).toBe(1);
  });
});

describe("models", () => {
  it("applies course defaults (365-day validity, published, not free)", async () => {
    const cat = await ExamCategory.create({ name: "PAU CET", shortName: "PAU CET", slug: "pau-cet" });
    const course = await Course.create({ title: "Complete Course", slug: "complete", examCategory: cat._id, price: 4999 });
    expect(course.validityDays).toBe(365);
    expect(course.isPublished).toBe(true);
    expect(course.isFree).toBe(false);
    expect(course.mrp).toBeNull();
  });

  it("lowercases slugs", async () => {
    const cat = await ExamCategory.create({ name: "PPMET", shortName: "PPMET", slug: "PPMET" });
    expect(cat.slug).toBe("ppmet");
  });
});
