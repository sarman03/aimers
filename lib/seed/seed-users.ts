import mongoose from "mongoose";
import { createAuth } from "@/lib/auth/auth";
import { hashPassword, savePasswordHash } from "@/lib/auth/passwords";
import type { Role } from "@/lib/auth/roles";
import { writeAudit } from "@/lib/audit/write-audit";

/** Creates or promotes a verified account. Assumes connectDB() was called. Used for the first admin and e2e accounts. */
export async function seedUser(opts: { email: string; name: string; role: Role; /** Only for test accounts; real people set their own at /forgot-password. */ password?: string }): Promise<"created" | "updated" | "unchanged"> {
  const auth = createAuth({
    db: mongoose.connection.db!,
    sendOtp: async () => {},
    nextjs: false,
    secret: process.env.BETTER_AUTH_SECRET ?? "seed-only-secret-seed-only-secret-123",
  });
  const ctx = await auth.$context;
  const email = opts.email.trim().toLowerCase();
  const existing = await ctx.internalAdapter.findUserByEmail(email);
  if (!existing) {
    const user = await ctx.internalAdapter.createUser(
      { email, name: opts.name, emailVerified: true, role: opts.role, status: "active" },
      { method: "admin" },
    );
    if (opts.password) await savePasswordHash(auth, user.id, await hashPassword(auth, opts.password));
    await writeAudit({ actorId: null, actorRole: "system", action: "user.seeded", targetType: "user", targetId: user.id, meta: { role: opts.role } });
    return "created";
  }
  const u = existing.user as typeof existing.user & { role?: string };
  if (u.role === opts.role && u.emailVerified) return "unchanged";
  await ctx.internalAdapter.updateUser(u.id, { role: opts.role, emailVerified: true });
  await writeAudit({ actorId: null, actorRole: "system", action: "user.role_set", targetType: "user", targetId: u.id, meta: { role: opts.role } });
  return "updated";
}
