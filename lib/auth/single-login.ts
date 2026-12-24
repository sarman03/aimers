import { APIError } from "better-auth/api";
import mongoose, { type mongo } from "mongoose";
import { deviceName } from "./device-name";
import { isRole } from "./roles";

/**
 * Students can be logged in on one browser at a time. A second login is refused until the first logs out, unless the
 * person proves the email address is theirs with an emailed code; that logs the first one out. Staff are not limited.
 */
export const ALREADY_LOGGED_IN = "ALREADY_LOGGED_IN";

const alreadyLoggedInMessage = (userAgent?: string | null) => {
  const device = deviceName(userAgent);
  return `You're already logged in on another device${device ? ` (${device})` : ""}. Log out there first, then log in here.`;
};

/** Better Auth may store userId as an ObjectId or a string depending on the adapter version. */
const ownedBy = (userId: string) => ({ $in: [userId, new mongoose.Types.ObjectId(userId)] }) as never;

/** Makes the database refuse a second login for a student, so two devices logging in at the same moment can't both succeed. */
export async function ensureSingleLoginIndex(db: mongo.Db): Promise<void> {
  await db.collection("sessions").createIndex({ singleLogin: 1 }, { name: "one_login_per_student", unique: true, partialFilterExpression: { singleLogin: { $type: "string" } } });
}

/**
 * Runs just before a login is saved. Returns the extra fields to save with it, or throws when the student is already
 * logged in elsewhere. `browserToken` is the login this browser already holds, which the new one replaces.
 */
export async function claimLogin(
  db: mongo.Db,
  user: { id: string; role?: unknown },
  opts: { browserToken: string | null; provedEmail: boolean },
): Promise<{ singleLogin?: string }> {
  const sessions = db.collection("sessions");
  const limited = !isRole(user.role) || user.role === "student";
  if (limited && !opts.provedEmail) {
    const active = await sessions.findOne({ userId: ownedBy(user.id), expiresAt: { $gt: new Date() }, token: { $ne: opts.browserToken } }, { projection: { userAgent: 1 } });
    if (active) throw new APIError("CONFLICT", { code: ALREADY_LOGGED_IN, message: alreadyLoggedInMessage(active.userAgent) });
  }
  // The browser is about to forget its current login, whoever's it is. Left behind, it would lock that student out.
  if (opts.browserToken) await sessions.deleteOne({ token: opts.browserToken });
  if (!limited) return {};
  // Without an emailed code, remove only expired logins: another device may have logged in since the check above.
  await sessions.deleteMany({ userId: ownedBy(user.id), ...(opts.provedEmail ? {} : { expiresAt: { $lte: new Date() } }) });
  return { singleLogin: user.id };
}

/** The message to show when a login failed because the student is logged in elsewhere; null for any other failure. */
export function blockedLoginMessage(err: unknown): string | null {
  const e = err as { code?: unknown; body?: { code?: string; message?: string }; keyPattern?: Record<string, unknown> } | null;
  if (e?.body?.code === ALREADY_LOGGED_IN) return e.body.message ?? alreadyLoggedInMessage();
  // Two logins at the same moment: the index refused the second.
  if (e?.code === 11000 && e.keyPattern?.singleLogin) return alreadyLoggedInMessage();
  return null;
}

/** Logs every student out, once, when the one-device rule goes live. Returns how many logins were ended. */
export async function signOutAllStudents(db: mongo.Db): Promise<number> {
  const staff = await db.collection("users").find({ role: { $in: ["teacher", "admin"] } }, { projection: { _id: 1 } }).toArray();
  const ids = staff.flatMap((u) => [u._id, String(u._id)]);
  return (await db.collection("sessions").deleteMany({ userId: { $nin: ids } as never })).deletedCount;
}
