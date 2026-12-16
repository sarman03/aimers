import mongoose from "mongoose";
import { createAuth } from "@/lib/auth/auth";
import { writeAudit } from "@/lib/audit/write-audit";
import type { Actor } from "../actor";
import { FieldError } from "../errors";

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
  const auth = createAuth({
    db: mongoose.connection.db!,
    sendOtp: async () => {},
    nextjs: false,
    secret: process.env.BETTER_AUTH_SECRET ?? "admin-create-only-secret-admin-create-1",
  });
  const ctx = await auth.$context;
  const user = await ctx.internalAdapter.createUser({ email, name: input.name.trim(), emailVerified: true, role: "student", status: "active" }, { method: "admin" });
  await writeAudit({ actorId: actor.id, actorRole: actor.role, action: "user.created_by_admin", targetType: "user", targetId: user.id, meta: { role: "student" } });
  return { id: user.id, created: true };
}
