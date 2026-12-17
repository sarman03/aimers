import { createHmac } from "node:crypto";
import mongoose from "mongoose";
import type { Auth } from "@/lib/auth/auth";
import { Batch, Enrolment, Test } from "@/lib/db/models";

/** Load-test accounts are recognisable and easy to remove: load-<n>@load-test.invalid. */
export const LOAD_EMAIL_DOMAIN = "load-test.invalid";
const DAY = 86_400_000;

export type LoadKit = {
  testId: string;
  questions: Array<{ key: string; options: string[] }>;
  cookies: string[];
};

/** Better Auth's signed cookie value: "<token>.<base64 HMAC-SHA256>", URI-encoded. */
export function signSessionToken(token: string, secret: string): string {
  return encodeURIComponent(`${token}.${createHmac("sha256", secret).update(token).digest("base64")}`);
}

/**
 * Creates `count` load-test students enrolled in the test's first batch, each with a signed-in session, and returns
 * what the k6 script needs: the test, its question keys and option ids, and one Cookie header per student.
 */
export async function makeLoadKit(auth: Auth, opts: { testId: string; count: number }): Promise<LoadKit> {
  const test = await Test.findById(opts.testId).lean();
  if (!test || test.status !== "published") throw new Error("Choose a published test.");
  if (!test.batches.length) throw new Error("The test needs a batch.");
  const batch = await Batch.findById(test.batches[0]).lean();
  if (!batch) throw new Error("The test's batch no longer exists.");
  const ctx = await auth.$context;
  const cookieName = ctx.authCookies.sessionToken.name;
  const users = mongoose.connection.db!.collection("users");
  const cookies: string[] = [];
  for (let n = 1; n <= opts.count; n++) {
    const email = `load-${n}@${LOAD_EMAIL_DOMAIN}`;
    const found = await ctx.internalAdapter.findUserByEmail(email);
    const user = found?.user ?? (await ctx.internalAdapter.createUser({ email, name: `Load Student ${n}`, emailVerified: true, role: "student", status: "active" }, { method: "load-test" }));
    await users.updateOne({ _id: new mongoose.Types.ObjectId(user.id) }, { $set: { role: "student", status: "active" } });
    await Enrolment.updateOne(
      { student: user.id, batch: batch._id },
      { $setOnInsert: { student: user.id, course: batch.course, batch: batch._id, status: "active", validFrom: new Date(), validUntil: new Date(Date.now() + 7 * DAY), source: "admin_grant" } },
      { upsert: true },
    );
    const session = await ctx.internalAdapter.createSession(user.id);
    cookies.push(`${cookieName}=${signSessionToken(session.token, ctx.secret)}`);
  }
  const questions = test.sections.flatMap((s) => s.questions.map((q) => ({ key: q.key, options: (q.snapshot?.options ?? []).map((o) => o.id) })));
  return { testId: opts.testId, questions, cookies };
}

/** Removes every load-test account with its sessions, enrolments and attempts. */
export async function removeLoadData(): Promise<number> {
  const db = mongoose.connection.db!;
  const ids = (await db.collection("users").find({ email: { $regex: `@${LOAD_EMAIL_DOMAIN.replace(".", "\\.")}$` } }, { projection: { _id: 1 } }).toArray()).map((u) => u._id);
  if (!ids.length) return 0;
  const asStrings = ids.map(String);
  await Promise.all([
    db.collection("sessions").deleteMany({ userId: { $in: [...ids, ...asStrings] } }),
    db.collection("accounts").deleteMany({ userId: { $in: [...ids, ...asStrings] } }),
    Enrolment.deleteMany({ student: { $in: ids } }),
    db.collection("attempts").deleteMany({ student: { $in: ids } }),
  ]);
  await db.collection("users").deleteMany({ _id: { $in: ids } });
  return ids.length;
}
