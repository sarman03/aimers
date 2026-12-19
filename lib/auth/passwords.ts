import mongoose from "mongoose";
import { connectDB } from "@/lib/db/connect";
import { checkRateLimit } from "@/lib/rate-limit";
import type { Auth } from "./auth";
import { ipHourlyLimit } from "./otp-throttle";

export const WRONG_LOGIN = "That email or password is not correct. If you forgot your password or never set one, use the link below.";
const TOO_MANY = "Too many login attempts. Please wait 15 minutes, or reset your password.";
const SUSPENDED = "This account is suspended. Please contact Aimers support.";
const CREDENTIAL = "credential";
const WINDOW_SEC = 15 * 60;

export async function hashPassword(auth: Auth, password: string): Promise<string> {
  return (await auth.$context).password.hash(password);
}

/** Saves the password hash, replacing any earlier one. Call it only once the person has proved they own the email. */
export async function savePasswordHash(auth: Auth, userId: string, hash: string): Promise<void> {
  const { internalAdapter } = await auth.$context;
  const accounts = await internalAdapter.findAccounts(userId);
  if (accounts.some((a) => a.providerId === CREDENTIAL)) await internalAdapter.updatePassword(userId, hash);
  else await internalAdapter.linkAccount({ userId, providerId: CREDENTIAL, accountId: userId, password: hash });
}

/** True when the account can log in with a password. Accounts created by an admin have none until the owner sets it. */
export async function hasPassword(userId: string): Promise<boolean> {
  await connectDB();
  const ids = [userId, new mongoose.Types.ObjectId(userId)] as unknown[];
  return !!(await mongoose.connection.db!.collection("accounts").findOne({ userId: { $in: ids } as never, providerId: CREDENTIAL, password: { $type: "string" } }));
}

/**
 * The first login step. The answer is the same for an unknown email, an account without a password and a wrong
 * password, and all three take as long, so nobody can find out which emails have accounts.
 */
export async function checkPassword(auth: Auth, input: { email: string; password: string }, ip: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const allowed = await Promise.all([
    checkRateLimit(`login:${input.email}:${ip}`, 10, WINDOW_SEC),
    checkRateLimit(`login-email:${input.email}`, 50, WINDOW_SEC),
    checkRateLimit(`login-ip:${ip}`, ipHourlyLimit() * 2, WINDOW_SEC),
  ]);
  if (allowed.includes(false)) return { ok: false, message: TOO_MANY };
  const ctx = await auth.$context;
  const found = await ctx.internalAdapter.findUserByEmail(input.email, { includeAccounts: true });
  const hash = found?.accounts?.find((a) => a.providerId === CREDENTIAL)?.password;
  if (!found || !hash) {
    await ctx.password.hash(input.password);
    return { ok: false, message: WRONG_LOGIN };
  }
  if (!(await ctx.password.verify({ hash, password: input.password }))) return { ok: false, message: WRONG_LOGIN };
  if ((found.user as { status?: string }).status === "suspended") return { ok: false, message: SUSPENDED };
  return { ok: true };
}
