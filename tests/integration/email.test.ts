import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { DevEmail, SiteContent } from "@/lib/db/models";
import { emailMode, sendEmail } from "@/lib/email/send";
import { teamInbox } from "@/lib/email/team";
import { otpEmail } from "@/lib/email/templates";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

describe("sendEmail", () => {
  it("uses the outbox when SMTP is not configured outside production", async () => {
    delete process.env.SMTP_USER;
    expect(emailMode()).toBe("outbox");
    await sendEmail({ to: "A@Example.com", subject: "Hi", text: "t", html: "<p>t</p>" });
    const saved = await DevEmail.findOne({ to: "a@example.com" }).lean();
    expect(saved?.subject).toBe("Hi");
  });

  it("fills the footer with the current contact details, and still sends without them", async () => {
    await sendEmail({ to: "a@x.com", ...otpEmail("123456") });
    expect((await DevEmail.findOne({ to: "a@x.com" }).lean())!.html).not.toMatch(/Need help|aimers-contact/);
    await SiteContent.create([{ key: "contact", data: { phone: "+91 90000 00000", email: "team@x.com" } }, { key: "whatsapp", data: { number: "919000000000" } }]);
    await sendEmail({ to: "b@x.com", ...otpEmail("123456") });
    const m = (await DevEmail.findOne({ to: "b@x.com" }).lean())!;
    expect(m.html).toContain("https://wa.me/919000000000");
    expect(m.html).toContain("mailto:team@x.com");
    expect(m.text).toContain("Need help? +91 90000 00000 or team@x.com");
  });
});

describe("teamInbox", () => {
  it("is the site's contact email, or the active admins when there is none", async () => {
    await mongoose.connection.db!.collection("users").insertMany([
      { email: "admin@x.com", role: "admin" }, { email: "old@x.com", role: "admin", status: "suspended" }, { email: "kid@x.com", role: "student" },
    ]);
    expect(await teamInbox()).toEqual(["admin@x.com"]);
    await SiteContent.create({ key: "contact", data: { email: "team@x.com" } });
    expect(await teamInbox()).toEqual(["team@x.com"]);
  });
});
