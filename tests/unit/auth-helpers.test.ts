import { describe, expect, it } from "vitest";
import { dashboardPathFor, isRole, safeNextPath } from "@/lib/auth/roles";
import { ageOn, isMinor, needsGuardianConsent, todayInIndia } from "@/lib/auth/age";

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
  it("decides minors and guardian consent", () => {
    expect(isMinor("2010-01-01", "2026-12-16")).toBe(true);
    expect(isMinor("2000-01-01", "2026-12-16")).toBe(false);
    expect(isMinor(null, "2026-12-16")).toBe(false);
    const minor = { role: "student", dateOfBirth: "2010-01-01", guardianConsentAt: null };
    expect(needsGuardianConsent(minor, "2026-12-16")).toBe(true);
    expect(needsGuardianConsent({ ...minor, guardianConsentAt: new Date() }, "2026-12-16")).toBe(false);
    expect(needsGuardianConsent({ ...minor, role: "teacher" }, "2026-12-16")).toBe(false);
  });
});
