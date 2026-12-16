import { describe, expect, it } from "vitest";
import { guardianConsentEmail, otpEmail } from "@/lib/email/templates";

describe("email templates", () => {
  it("puts the code in the text and html and says it lasts 10 minutes", () => {
    const m = otpEmail("123456");
    expect(m.subject).toMatch(/verification code/i);
    expect(m.text).toContain("123456");
    expect(m.html).toContain("123456");
    expect(m.text).toMatch(/10 minutes/);
  });

  it("escapes names in the guardian email", () => {
    const m = guardianConsentEmail({ guardianName: "<b>Mum</b>", studentName: "Ravi & Co", link: "https://x.test/guardian-consent/abc" });
    expect(m.html).not.toContain("<b>Mum</b>");
    expect(m.html).toContain("&lt;b&gt;Mum&lt;/b&gt;");
    expect(m.html).toContain("Ravi &amp; Co");
    expect(m.text).toContain("https://x.test/guardian-consent/abc");
  });
});
