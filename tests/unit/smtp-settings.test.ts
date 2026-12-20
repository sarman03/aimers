import { describe, expect, it } from "vitest";
import { smtpSettings } from "@/lib/email/send";

describe("smtpSettings", () => {
  it("uses Gmail when no server is named", () => {
    expect(smtpSettings({ SMTP_USER: "a@gmail.com", SMTP_PASS: "p" })).toEqual({
      transport: { host: "smtp.gmail.com", port: 465, secure: true, auth: { user: "a@gmail.com", pass: "p" } },
      from: "Aimers <a@gmail.com>",
      replyTo: undefined,
    });
  });

  it("uses the named server (Resend), its sender and a reply-to address", () => {
    const s = smtpSettings({ SMTP_HOST: "smtp.resend.com", SMTP_PORT: "587", SMTP_USER: "resend", SMTP_PASS: "re_x", EMAIL_FROM: "Aimers <noreply@aimers.test>", EMAIL_REPLY_TO: "team@gmail.com" });
    expect(s.transport).toEqual({ host: "smtp.resend.com", port: 587, secure: false, auth: { user: "resend", pass: "re_x" } });
    expect(s.from).toBe("Aimers <noreply@aimers.test>");
    expect(s.replyTo).toBe("team@gmail.com");
  });
});
