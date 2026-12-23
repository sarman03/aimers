import { describe, expect, it } from "vitest";
import { dashboardPathFor, isRole, safeNextPath } from "@/lib/auth/roles";
import { ageOn, todayInIndia } from "@/lib/auth/age";

describe("roles", () => {
  it("maps roles to dashboards", () => {
    expect(dashboardPathFor("student")).toBe("/student");
    expect(dashboardPathFor("teacher")).toBe("/teacher");
    expect(dashboardPathFor("admin")).toBe("/admin");
  });
  it("recognises roles", () => {
    expect(isRole("admin")).toBe(true);
    expect(isRole("root")).toBe(false);
  });
  it("only allows same-site relative next paths", () => {
    expect(safeNextPath("/courses/x?a=1")).toBe("/courses/x?a=1");
    expect(safeNextPath("//evil.com")).toBeNull();
    expect(safeNextPath("https://evil.com")).toBeNull();
    expect(safeNextPath("/\\evil.com")).toBeNull();
    expect(safeNextPath("")).toBeNull();
    expect(safeNextPath(null)).toBeNull();
  });
});

describe("age", () => {
  it("uses the Indian calendar date", () => {
    // 2026-12-16 20:00 UTC is already 17 Dec in India (UTC+5:30)
    expect(todayInIndia(new Date("2026-12-16T20:00:00Z"))).toBe("2026-12-17");
  });
  it("counts birthdays exactly", () => {
    expect(ageOn("2008-12-17", "2026-12-16")).toBe(17);
    expect(ageOn("2008-12-16", "2026-12-16")).toBe(18);
  });
});
