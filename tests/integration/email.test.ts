import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { DevEmail } from "@/lib/db/models";
import { emailMode, sendEmail } from "@/lib/email/send";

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
});
