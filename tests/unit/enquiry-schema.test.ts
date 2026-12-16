import { describe, expect, it } from "vitest";
import { z } from "zod";
import { enquirySchema } from "@/lib/enquiries/schema";

const valid = { name: "Simran Kaur", mobile: "98765 43210", email: "", purpose: "admission", message: "Hi", source: "contact" };

describe("enquirySchema", () => {
  it("accepts a valid enquiry and normalises mobile and empty email", () => {
    const r = enquirySchema.parse(valid);
    expect(r.mobile).toBe("9876543210");
    expect(r.email).toBeUndefined();
  });
  it("accepts +91 prefixed numbers", () => {
    expect(enquirySchema.parse({ ...valid, mobile: "+91-98765-43210" }).mobile).toBe("9876543210");
  });
  it("rejects bad mobile, short name, bad email and unknown purpose", () => {
    const r = enquirySchema.safeParse({ ...valid, mobile: "12345", name: "A", email: "nope", purpose: "spam" });
    expect(r.success).toBe(false);
    const fields = Object.keys(z.flattenError(r.error!).fieldErrors).sort();
    expect(fields).toEqual(["email", "mobile", "name", "purpose"]);
  });
});
