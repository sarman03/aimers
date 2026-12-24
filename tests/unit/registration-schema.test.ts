import { describe, expect, it } from "vitest";
import { z } from "zod";
import { registrationSchema } from "@/lib/auth/registration-schema";

const schema = registrationSchema({ examSlugs: ["pau-cet", "ppmet"], today: "2026-12-16" });
const adult = {
  name: "Asha Rani", email: "Asha@Example.com", password: "asha pass 1", mobile: "98765 43210", city: "Ludhiana", state: "Punjab",
  qualification: "12th pass", stream: "Medical", targetExam: "pau-cet", targetYear: "2027", coursePreference: "",
  dateOfBirth: "2005-05-05", acceptTerms: "on",
};
const fieldsOf = (r: { error?: z.ZodError }) => Object.keys(z.flattenError(r.error!).fieldErrors);

describe("registrationSchema", () => {
  it("accepts and normalises an adult", () => {
    const r = schema.parse(adult);
    expect(r.email).toBe("asha@example.com");
    expect(r.mobile).toBe("9876543210");
    expect(r.targetYear).toBe(2027);
  });

  it("requires terms, a known exam and a valid Indian mobile", () => {
    const res = schema.safeParse({ ...adult, acceptTerms: undefined, targetExam: "nope", mobile: "12345" });
    expect(res.success).toBe(false);
    expect(fieldsOf(res)).toEqual(expect.arrayContaining(["acceptTerms", "targetExam", "mobile"]));
  });

  it("needs a password of at least 8 characters and keeps it exactly as typed", () => {
    expect(fieldsOf(schema.safeParse({ ...adult, password: "short12" }))).toEqual(["password"]);
    expect(fieldsOf(schema.safeParse({ ...adult, password: undefined }))).toEqual(["password"]);
    expect(fieldsOf(schema.safeParse({ ...adult, password: "a".repeat(129) }))).toEqual(["password"]);
    expect(schema.parse({ ...adult, password: " Asha pass " }).password).toBe(" Asha pass ");
  });

  it("needs a stream from the list", () => {
    expect(fieldsOf(schema.safeParse({ ...adult, stream: undefined }))).toEqual(["stream"]);
    expect(fieldsOf(schema.safeParse({ ...adult, stream: "Arts" }))).toEqual(["stream"]);
  });

  it("accepts under-18s with no extra details", () => {
    expect(schema.safeParse({ ...adult, dateOfBirth: "2010-01-01" }).success).toBe(true);
  });

  it("takes students from their 16th birthday, and tells younger ones why not", () => {
    expect(schema.safeParse({ ...adult, dateOfBirth: "2010-12-16" }).success).toBe(true);
    const young = schema.safeParse({ ...adult, dateOfBirth: "2010-12-17" });
    expect(young.error?.issues.map((i) => i.message)).toEqual(["You must be at least 16 to join Aimers"]);
  });

  it("rejects impossible birth dates and past target years", () => {
    expect(schema.safeParse({ ...adult, dateOfBirth: "2025-01-01" }).success).toBe(false);
    expect(schema.safeParse({ ...adult, targetYear: "2020" }).success).toBe(false);
  });
});
