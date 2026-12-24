import mongoose from "mongoose";
import { createAuth } from "@/lib/auth/auth";
import { deviceName } from "@/lib/auth/device-name";
import type { Role } from "@/lib/auth/roles";
import { connectDB } from "@/lib/db/connect";
import { writeAudit } from "@/lib/audit/write-audit";
import type { Actor } from "../actor";
import { FieldError, NotFoundError } from "../errors";

export const usersCollection = () => mongoose.connection.db!.collection("users");

/**
 * Finds a student by email, or creates a verified student account when `name` is given (offline payments, admin grants).
 * Staff emails are refused so a payment can never be attached to a teacher or admin.
 */
export async function findOrCreateStudent(input: { email: string; name: string }, actor: Actor): Promise<{ id: string; created: boolean }> {
  const email = input.email.trim().toLowerCase();
  const existing = await usersCollection().findOne({ email }, { projection: { role: 1 } });
  if (existing) {
    if (existing.role && existing.role !== "student") throw new FieldError("studentEmail", "This email belongs to a staff account");
    return { id: existing._id.toString(), created: false };
  }
  if (!input.name.trim()) throw new FieldError("studentName", "No account uses this email. Enter the student's name to create one");
  const id = await createAccount({ email, name: input.name, role: "student" }, actor);
  return { id, created: true };
}

/** Better Auth for admin work outside a request: making accounts and setting passwords. It never sends codes. */
export function adminAuth() {
  return createAuth({
    db: mongoose.connection.db!,
    sendOtp: async () => {},
    nextjs: false,
    secret: process.env.BETTER_AUTH_SECRET ?? "admin-create-only-secret-admin-create-1",
  });
}

/** Creates a verified account with the given role. The caller checks the email is free. */
export async function createAccount(input: { email: string; name: string; role: Role }, actor: Actor): Promise<string> {
  const ctx = await adminAuth().$context;
  const user = await ctx.internalAdapter.createUser(
    { email: input.email.trim().toLowerCase(), name: input.name.trim(), emailVerified: true, role: input.role, status: "active" },
    { method: "admin" },
  );
  await writeAudit({ actorId: actor.id, actorRole: actor.role, action: "user.created_by_admin", targetType: "user", targetId: user.id, meta: { role: input.role } });
  return user.id;
}

/** Where and since when a student is logged in, or null. */
export async function activeLogin(id: string): Promise<{ device: string; since: string } | null> {
  if (!mongoose.isValidObjectId(id)) return null;
  await connectDB();
  const s = await mongoose.connection.db!.collection("sessions").findOne(
    { userId: { $in: [id, new mongoose.Types.ObjectId(id)] } as never, expiresAt: { $gt: new Date() } },
    { sort: { createdAt: -1 }, projection: { userAgent: 1, createdAt: 1 } },
  );
  return s && { device: deviceName(s.userAgent) ?? "Unknown device", since: new Date(s.createdAt).toISOString() };
}

/** Logs a student out of their device, for when they can't reach it or their email. */
export async function signOutStudent(id: string, actor: Actor): Promise<void> {
  if (!mongoose.isValidObjectId(id)) throw new NotFoundError("This student");
  await connectDB();
  const _id = new mongoose.Types.ObjectId(id);
  if (!(await usersCollection().findOne({ _id, role: "student" }, { projection: { _id: 1 } }))) throw new NotFoundError("This student");
  await mongoose.connection.db!.collection("sessions").deleteMany({ userId: { $in: [_id, id] } as never });
  await writeAudit({ actorId: actor.id, actorRole: actor.role, action: "user.signed_out", targetType: "user", targetId: id, meta: { role: "student" } });
}

/** Suspends (and signs out everywhere) or reactivates an account of the given role. */
export async function setAccountStatus(id: string, role: Role, status: "active" | "suspended", actor: Actor): Promise<void> {
  if (!mongoose.isValidObjectId(id)) throw new NotFoundError("This account");
  const _id = new mongoose.Types.ObjectId(id);
  const res = await usersCollection().updateOne({ _id, role }, { $set: { status, updatedAt: new Date() } });
  if (res.matchedCount === 0) throw new NotFoundError(role === "student" ? "This student" : "This account");
  // Better Auth may store userId as an ObjectId or a string depending on the adapter version.
  if (status === "suspended") await mongoose.connection.db!.collection("sessions").deleteMany({ userId: { $in: [_id, id] } });
  await writeAudit({ actorId: actor.id, actorRole: actor.role, action: `user.${status === "suspended" ? "suspended" : "reactivated"}`, targetType: "user", targetId: id, meta: { role } });
}
