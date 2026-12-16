import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { AuditLog, DevEmail } from "@/lib/db/models";
import { confirmGuardianConsent, getConsentRequest, recordGuardianConsentByAdmin, requestGuardianConsent } from "@/lib/auth/guardian-consent";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

async function makeMinor() {
  const users = mongoose.connection.db!.collection("users");
  const { insertedId } = await users.insertOne({ name: "Ravi", email: "ravi@x.com", role: "student", guardianName: "Sunita", guardianEmail: "mum@x.com" });
  return { id: insertedId.toString(), name: "Ravi", guardianName: "Sunita", guardianEmail: "mum@x.com" };
}
const tokenFrom = (text: string) => text.match(/guardian-consent\/([A-Za-z0-9_-]+)/)![1];

describe("guardian consent", () => {
  it("emails the guardian once, then confirms with the link token", async () => {
    const user = await makeMinor();
    expect(await requestGuardianConsent(user)).toBe("sent");
    expect(await requestGuardianConsent(user)).toBe("already_pending");
    const email = await DevEmail.findOne({ to: "mum@x.com" }).lean();
    const token = tokenFrom(email!.text);

    expect(await getConsentRequest(token)).toEqual({ studentName: "Ravi", guardianName: "Sunita" });
    expect(await confirmGuardianConsent(token, { ip: "1.2.3.4" })).toBe(true);
    expect(await confirmGuardianConsent(token, { ip: "1.2.3.4" })).toBe(false);
    expect(await getConsentRequest(token)).toBeNull();

    const saved = await mongoose.connection.db!.collection("users").findOne({ email: "ravi@x.com" });
    expect(saved?.guardianConsentAt).toBeInstanceOf(Date);
    expect(await AuditLog.countDocuments({ action: "guardian.consent.confirmed" })).toBe(1);
  });

  it("rejects unknown tokens and skips users without a guardian", async () => {
    expect(await getConsentRequest("nope")).toBeNull();
    expect(await requestGuardianConsent({ id: new mongoose.Types.ObjectId().toString(), name: "A" })).toBe("no_guardian");
  });

  it("lets an admin record consent manually, with an audit entry", async () => {
    const user = await makeMinor();
    const adminId = new mongoose.Types.ObjectId().toString();
    await recordGuardianConsentByAdmin(user.id, adminId);
    const saved = await mongoose.connection.db!.collection("users").findOne({ email: "ravi@x.com" });
    expect(saved?.guardianConsentAt).toBeInstanceOf(Date);
    expect(await AuditLog.findOne({ action: "guardian.consent.recorded_by_admin" }).lean()).toMatchObject({ actorRole: "admin" });
  });
});
