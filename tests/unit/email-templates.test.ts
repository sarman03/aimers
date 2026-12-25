import { describe, expect, it } from "vitest";
import { LIFETIME, accessUntil } from "@/lib/access-end";
import { accessGrantedEmail, enquiryAlert, otpEmail } from "@/lib/email/templates";

describe("email templates", () => {
  it("puts the code in the text and html and says it lasts 10 minutes", () => {
    const m = otpEmail("123456");
    expect(m.subject).toMatch(/verification code/i);
    expect(m.text).toContain("123456");
    expect(m.html).toContain("123456");
    expect(m.text).toMatch(/10 minutes/);
  });

  it("lists every course given, with its batch and end date", () => {
    const course = (title: string) => ({ title, batchName: "Fateh Batch 2027", access: accessUntil("2028-01-12T00:00:00Z") });
    const m = accessGrantedEmail({ studentName: "Asha", courses: [course("PAU CET & BSET"), course("PPMET & Nursing")], link: "https://x.test/student" });
    expect(m.subject).toBe("Your Aimers courses are active");
    expect(m.html).toContain("PAU CET &amp; BSET");
    expect(m.text).toContain("PPMET & Nursing: Fateh Batch 2027\nUntil 12 Jan 2028");
    expect(accessUntil(LIFETIME)).toBe("Lifetime access");
  });

  it("escapes what visitors type in team alerts and leaves out empty details", () => {
    const m = enquiryAlert({ name: "<script>x</script>", mobile: "9876543210", email: "", purpose: "General enquiry", message: "Line 1\n<img src=x>", link: "https://x.test/admin" });
    expect(m.html).not.toMatch(/<script>|<img src=x>/);
    expect(m.html).toContain("Line 1<br>&lt;img src=x&gt;");
    expect(m.text).not.toContain("Email:");
  });
});
