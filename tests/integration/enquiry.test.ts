import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { EmailQueue, Enquiry, SiteContent } from "@/lib/db/models";
import { checkRateLimit } from "@/lib/rate-limit";
import { createEnquiry } from "@/lib/enquiries/create-enquiry";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const input = { name: "Simran Kaur", mobile: "9876543210", purpose: "course", message: "Fees?", source: "home" };

describe("checkRateLimit", () => {
  it("allows up to the limit within a window, then blocks", async () => {
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await checkRateLimit("k", 3, 3600));
    expect(results).toEqual([true, true, true, false]);
    expect(await checkRateLimit("other", 3, 3600)).toBe(true);
  });
});

describe("createEnquiry", () => {
  it("saves a valid enquiry", async () => {
    expect(await createEnquiry(input, { ip: "1.1.1.1" })).toEqual({ ok: true });
    const saved = await Enquiry.findOne().lean();
    expect(saved).toMatchObject({ name: "Simran Kaur", mobile: "9876543210", purpose: "course", source: "home", status: "new" });
  });

  it("returns field errors and saves nothing for invalid input", async () => {
    const r = await createEnquiry({ ...input, mobile: "1" }, { ip: "1.1.1.1" });
    expect(r).toMatchObject({ ok: false, reason: "invalid" });
    if (!r.ok && r.reason === "invalid") expect(r.fieldErrors.mobile).toBeTruthy();
    expect(await Enquiry.countDocuments()).toBe(0);
  });

  it("emails the team about a saved enquiry, but not about spam", async () => {
    await SiteContent.create({ key: "contact", data: { email: "team@x.com" } });
    await createEnquiry({ ...input, website: "http://spam" }, { ip: "1.1.1.1" });
    await createEnquiry(input, { ip: "1.1.1.1" });
    expect(await EmailQueue.find().lean()).toMatchObject([{ kind: "team_enquiry", to: "team@x.com", subject: "New enquiry: Simran Kaur, Course enquiry" }]);
  });

  it("silently drops honeypot submissions", async () => {
    expect(await createEnquiry({ ...input, website: "http://spam" }, { ip: "1.1.1.1" })).toEqual({ ok: true });
    expect(await Enquiry.countDocuments()).toBe(0);
  });

  it("rate-limits to 5 enquiries per IP per hour", async () => {
    for (let i = 0; i < 5; i++) expect((await createEnquiry(input, { ip: "2.2.2.2" })).ok).toBe(true);
    expect(await createEnquiry(input, { ip: "2.2.2.2" })).toEqual({ ok: false, reason: "rate_limited" });
    expect(await Enquiry.countDocuments()).toBe(5);
  });
});
