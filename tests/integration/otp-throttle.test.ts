import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { checkOtpSendAllowed } from "@/lib/auth/otp-throttle";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const t0 = new Date("2026-12-16T10:00:00Z");
const at = (sec: number) => new Date(t0.getTime() + sec * 1000);

describe("checkOtpSendAllowed", () => {
  it("enforces 60 seconds between sends to the same email", async () => {
    expect(await checkOtpSendAllowed("a@x.com", "1.1.1.1", at(0))).toEqual({ ok: true });
    expect(await checkOtpSendAllowed("A@x.com", "1.1.1.1", at(59))).toEqual({ ok: false, reason: "too_soon", retryAfterSec: 1 });
    expect(await checkOtpSendAllowed("a@x.com", "1.1.1.1", at(60))).toEqual({ ok: true });
  });

  it("allows at most 10 sends per email per hour", async () => {
    for (let i = 0; i < 10; i++) expect((await checkOtpSendAllowed("b@x.com", "2.2.2.2", at(i * 61))).ok).toBe(true);
    const blocked = await checkOtpSendAllowed("b@x.com", "2.2.2.2", at(10 * 61));
    expect(blocked).toMatchObject({ ok: false, reason: "hourly_limit" });
    expect((await checkOtpSendAllowed("b@x.com", "2.2.2.2", at(3600 + 61))).ok).toBe(true);
  });

  it("limits sends per IP across different emails", async () => {
    process.env.OTP_IP_HOURLY_LIMIT = "3";
    for (let i = 0; i < 3; i++) expect((await checkOtpSendAllowed(`u${i}@x.com`, "9.9.9.9", at(i))).ok).toBe(true);
    expect(await checkOtpSendAllowed("u9@x.com", "9.9.9.9", at(5))).toMatchObject({ ok: false, reason: "ip_limit" });
    delete process.env.OTP_IP_HOURLY_LIMIT;
  });
});
