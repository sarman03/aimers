import { describe, expect, it } from "vitest";
import { z } from "zod";
import { slugify } from "@/lib/slug";
import { checkbox, formValues, intField, invalid, linesToList, optionalInt, optionalSlug, toFormError } from "@/lib/admin/form-data";
import { AdminRuleError, FieldError } from "@/lib/admin/errors";
import { istDate, toDateInput } from "@/lib/admin/dates";

describe("slugify", () => {
  it("makes URL-safe slugs", () => {
    expect(slugify("PAU CET Complete Course 2027")).toBe("pau-cet-complete-course-2027");
    expect(slugify("  Física & Química!! ")).toBe("fisica-quimica");
    expect(slugify("---")).toBe("");
    expect(slugify("a".repeat(120))).toHaveLength(80);
  });
});

describe("formValues", () => {
  it("collects strings and repeated fields", () => {
    const fd = new FormData();
    fd.append("name", "Biology");
    fd.append("examCategories", "a");
    fd.append("examCategories", "b");
    expect(formValues(fd, ["examCategories", "faculty"])).toEqual({ name: "Biology", examCategories: ["a", "b"], faculty: [] });
  });
});

describe("zod field helpers", () => {
  it("parses checkboxes, numbers and optional slugs", () => {
    const s = z.object({ on: checkbox, n: intField("Order", 0, 10, 0), m: optionalInt("MRP", 0, 100), slug: optionalSlug });
    expect(s.parse({ on: "on", n: "3", m: "", slug: "" })).toEqual({ on: true, n: 3, m: null, slug: "" });
    expect(s.parse({ n: "", m: "50", slug: "ok-slug" })).toEqual({ on: false, n: 0, m: 50, slug: "ok-slug" });
    expect(s.safeParse({ n: "11", m: "", slug: "" }).success).toBe(false);
    expect(s.safeParse({ n: "1", m: "", slug: "Bad Slug" }).success).toBe(false);
  });

  it("turns errors into form state", () => {
    const r = z.object({ name: z.string().min(1, "Name is required") }).safeParse({ name: "" });
    expect(invalid(r.error!)).toEqual({ error: "Please correct the highlighted fields.", fieldErrors: { name: "Name is required" } });
    expect(toFormError(new FieldError("slug", "Taken"))).toEqual({ error: "Please correct the highlighted fields.", fieldErrors: { slug: "Taken" } });
    expect(toFormError(new AdminRuleError("Blocked"))).toEqual({ error: "Blocked" });
    expect(() => toFormError(new Error("boom"))).toThrow("boom");
  });

  it("splits lines", () => {
    expect(linesToList(" a \n\n b\r\n")).toEqual(["a", "b"]);
  });
});

describe("IST dates", () => {
  it("round-trips date inputs in India time", () => {
    const d = istDate("2027-01-05");
    expect(d.toISOString()).toBe("2027-01-04T18:30:00.000Z");
    expect(toDateInput(d)).toBe("2027-01-05");
    expect(toDateInput(null)).toBe("");
  });
});
