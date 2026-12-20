import { randomInt } from "node:crypto";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db/connect";
import { checkRateLimit } from "@/lib/rate-limit";
import type { Auth } from "./auth";
import { ipHourlyLimit } from "./otp-throttle";

export const WRONG_LOGIN = "That email or password is not correct.";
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

// No look-alike characters (0/O, 1/l/I), so it can be read out or typed from a phone.
const TEMP_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";

/** A random 12-character password in three groups, e.g. "Kp7m-x3Qd-9tRw". */
export function temporaryPassword(): string {
  const pick = () => Array.from({ length: 4 }, () => TEMP_CHARS[randomInt(TEMP_CHARS.length)]).join("");
  return [pick(), pick(), pick()].join("-");
}

/**
 * Gives an account a new temporary password and returns it, to be emailed straight away and never stored. The
 * dashboard then asks for a new password before anything else. Any earlier password stops working and every
 * device is signed out.
 */
export async function setTemporaryPassword(auth: Auth, userId: string): Promise<string> {
  const password = temporaryPassword();
  await savePasswordHash(auth, userId, await hashPassword(auth, password));
  const _id = new mongoose.Types.ObjectId(userId);
  await mongoose.connection.db!.collection("users").updateOne({ _id }, { $set: { mustChangePassword: true, updatedAt: new Date() } });
  await mongoose.connection.db!.collection("sessions").deleteMany({ userId: { $in: [_id, userId] } as never });
  return password;
}

/** Replaces the temporary password with the person's own and signs out every other device. */
export async function replaceTemporaryPassword(auth: Auth, userId: string, password: string, keepSessionToken: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const ctx = await auth.$context;
  const hash = (await ctx.internalAdapter.findAccounts(userId)).find((a) => a.providerId === CREDENTIAL)?.password;
  if (hash && (await ctx.password.verify({ hash, password }))) return { ok: false, message: "Choose a new password, not the temporary one." };
  await savePasswordHash(auth, userId, await hashPassword(auth, password));
  const _id = new mongoose.Types.ObjectId(userId);
  await mongoose.connection.db!.collection("users").updateOne({ _id }, { $set: { mustChangePassword: false, updatedAt: new Date() } });
  await mongoose.connection.db!.collection("sessions").deleteMany({ userId: { $in: [_id, userId] } as never, token: { $ne: keepSessionToken } });
  return { ok: true };
}

/**
 * Settings: changes the password after checking the current one (the same limits as logging in), and signs out every
 * other device.
 */
export async function changeOwnPassword(
  auth: Auth,
  user: { id: string; email: string },
  input: { current: string; password: string },
  ip: string,
  keepSessionToken: string,
): Promise<{ ok: true } | { ok: false; field: "current" | "password"; message: string }> {
  const check = await checkPassword(auth, { email: user.email, password: input.current }, ip);
  if (!check.ok) return { ok: false, field: "current", message: check.message === WRONG_LOGIN ? "That isn't your current password." : check.message };
  if (input.current === input.password) return { ok: false, field: "password", message: "Choose a new password, not your current one." };
  await savePasswordHash(auth, user.id, await hashPassword(auth, input.password));
  const _id = new mongoose.Types.ObjectId(user.id);
  await mongoose.connection.db!.collection("users").updateOne({ _id }, { $set: { mustChangePassword: false, updatedAt: new Date() } });
  await mongoose.connection.db!.collection("sessions").deleteMany({ userId: { $in: [_id, user.id] } as never, token: { $ne: keepSessionToken } });
  return { ok: true };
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
