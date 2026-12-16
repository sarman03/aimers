import { createHash, randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { writeAudit } from "@/lib/audit/write-audit";
import { connectDB } from "@/lib/db/connect";
import { GuardianConsent } from "@/lib/db/models";
import { guardianConsentEmail } from "@/lib/email/templates";
import { sendEmail } from "@/lib/email/send";
import { absoluteUrl } from "@/lib/seo";

const TTL_MS = 7 * 24 * 3_600_000;
const hash = (token: string) => createHash("sha256").update(token).digest("hex");
const users = () => mongoose.connection.db!.collection("users");

export async function requestGuardianConsent(user: {
  id: string;
  name: string;
  guardianName?: string | null;
  guardianEmail?: string | null;
}): Promise<"sent" | "already_pending" | "no_guardian"> {
  if (!user.guardianEmail || !user.guardianName) return "no_guardian";
  await connectDB();
  const userId = new mongoose.Types.ObjectId(user.id);
  const pending = await GuardianConsent.exists({ user: userId, usedAt: null, expiresAt: { $gt: new Date() } });
  if (pending) return "already_pending";

  const token = randomBytes(32).toString("base64url");
  await GuardianConsent.create({ user: userId, tokenHash: hash(token), guardianEmail: user.guardianEmail, expiresAt: new Date(Date.now() + TTL_MS) });
  const link = absoluteUrl(`/guardian-consent/${token}`);
  await sendEmail({ to: user.guardianEmail, ...guardianConsentEmail({ guardianName: user.guardianName, studentName: user.name, link }) });
  return "sent";
}

async function findValid(token: string) {
  await connectDB();
  return GuardianConsent.findOne({ tokenHash: hash(token), usedAt: null, expiresAt: { $gt: new Date() } }).lean();
}

export async function getConsentRequest(token: string): Promise<{ studentName: string; guardianName: string } | null> {
  const req = await findValid(token);
  if (!req) return null;
  const user = await users().findOne({ _id: req.user });
  if (!user) return null;
  return { studentName: String(user.name), guardianName: String(user.guardianName ?? "") };
}

export async function confirmGuardianConsent(token: string, meta: { ip: string }): Promise<boolean> {
  await connectDB();
  const now = new Date();
  const req = await GuardianConsent.findOneAndUpdate(
    { tokenHash: hash(token), usedAt: null, expiresAt: { $gt: now } },
    { $set: { usedAt: now } },
    { returnDocument: "after" },
  ).lean();
  if (!req) return false;
  await users().updateOne({ _id: req.user }, { $set: { guardianConsentAt: now, updatedAt: now } });
  await writeAudit({
    actorId: null,
    actorRole: "guardian",
    action: "guardian.consent.confirmed",
    targetType: "user",
    targetId: req.user.toString(),
    meta: { ip: meta.ip, guardianEmail: req.guardianEmail },
  });
  return true;
}

export async function recordGuardianConsentByAdmin(userId: string, adminId: string): Promise<void> {
  await connectDB();
  const now = new Date();
  await users().updateOne({ _id: new mongoose.Types.ObjectId(userId) }, { $set: { guardianConsentAt: now, updatedAt: now } });
  await writeAudit({ actorId: adminId, actorRole: "admin", action: "guardian.consent.recorded_by_admin", targetType: "user", targetId: userId });
}
