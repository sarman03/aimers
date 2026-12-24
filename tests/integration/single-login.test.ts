import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { cookieFrom, makeTestAuth } from "../helpers/auth";
import { AuditLog } from "@/lib/db/models";
import { activeLogin, signOutStudent } from "@/lib/admin/students/students";
import { signInWithPassword } from "@/lib/auth/flows";
import { hashPassword, savePasswordHash } from "@/lib/auth/passwords";
import { ensureSingleLoginIndex, signOutAllStudents } from "@/lib/auth/single-login";

const PHONE = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36";
const LAPTOP = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0";

const jar = vi.hoisted(() => new Map<string, string>());
const current = vi.hoisted(() => ({ auth: null as unknown }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": "10.0.0.9" }),
  cookies: async () => ({
    get: (k: string) => (jar.has(k) ? { value: jar.get(k) } : undefined),
    set: (k: string, v: string) => void jar.set(k, v),
    delete: (k: string) => void jar.delete(k),
  }),
}));
vi.mock("@/lib/auth/auth", async (original) => ({ ...(await original<typeof import("@/lib/auth/auth")>()), getAuth: async () => current.auth }));
import { logIn, requestDeviceSwitch, verifyLoginCode } from "@/lib/auth/actions";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(async () => {
  jar.clear();
  await clearTestDB();
  await ensureSingleLoginIndex(mongoose.connection.db!);
});

const password = "right-pass";
const start = { step: "email" } as const;
const sessions = () => mongoose.connection.db!.collection("sessions");
const form = (o: Record<string, string>) => Object.entries(o).reduce((f, [k, v]) => (f.set(k, v), f), new FormData());
const from = (userAgent: string, cookie?: Headers) => {
  const h = new Headers({ "x-forwarded-for": "10.0.0.3", "user-agent": userAgent });
  if (cookie) h.set("cookie", cookie.get("cookie")!);
  return h;
};

async function setup(role = "student", email = "a@x.com") {
  const t = makeTestAuth();
  current.auth = t.auth;
  const id = await addUser(t.auth, email, role);
  const login = async (userAgent: string, cookie?: Headers, as = email) =>
    cookieFrom((await t.auth.api.signInEmail({ body: { email: as, password }, headers: from(userAgent, cookie), returnHeaders: true })).headers);
  return { ...t, id, email, login };
}
async function addUser(auth: ReturnType<typeof makeTestAuth>["auth"], email: string, role = "student") {
  const u = await (await auth.$context).internalAdapter.createUser({ email, name: "U", emailVerified: true, role, status: "active" }, { method: "email-otp" });
  await savePasswordHash(auth, u.id, await hashPassword(auth, password));
  return u.id;
}

describe("one login at a time for students", () => {
  it("refuses a second device, names the first, and leaves the first logged in", async () => {
    const { auth, email, login } = await setup();
    const phone = await login(PHONE);
    expect(await signInWithPassword(auth, { email, password }, from(LAPTOP))).toMatchObject({ ok: false, blocked: true, message: expect.stringContaining("Chrome on Android") });
    expect(await auth.api.getSession({ headers: phone })).not.toBeNull();
    expect(await sessions().countDocuments()).toBe(1);
  });

  it("allows the second device once the first has logged out", async () => {
    const { auth, login } = await setup();
    const phone = await login(PHONE);
    await auth.api.signOut({ headers: phone });
    expect(await auth.api.getSession({ headers: await login(LAPTOP) })).not.toBeNull();
  });

  it("lets the same browser log in again, and ignores a login that has expired", async () => {
    const { login } = await setup();
    await login(PHONE, await login(PHONE));
    expect(await sessions().countDocuments()).toBe(1);
    await sessions().updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    await login(LAPTOP);
    expect(await sessions().countDocuments()).toBe(1);
  });

  it("frees the previous student when someone else logs in on the same browser", async () => {
    const { auth, login } = await setup();
    await addUser(auth, "b@x.com");
    const shared = await login(PHONE);
    await login(PHONE, shared, "b@x.com");
    await login(LAPTOP); // the first student is not locked out by the login that browser has forgotten
    expect(await sessions().countDocuments()).toBe(2);
  });

  it("lets only one of several simultaneous logins through", async () => {
    const { auth, email } = await setup();
    const res = await Promise.all([PHONE, LAPTOP, PHONE, LAPTOP].map((ua) => signInWithPassword(auth, { email, password }, from(ua))));
    expect(res.filter((r) => r.ok)).toHaveLength(1);
    expect(res.filter((r) => !r.ok && r.blocked)).toHaveLength(3);
    expect(await sessions().countDocuments()).toBe(1);
  });

  it("does not limit teachers and admins", async () => {
    for (const role of ["teacher", "admin"]) {
      const { auth, login } = await setup(role, `${role}@x.com`);
      const first = await login(PHONE);
      await login(LAPTOP);
      expect(await auth.api.getSession({ headers: first })).not.toBeNull();
    }
  });
});

describe("getting back in without the old device", () => {
  it("logs the old device out with an emailed code, only after the right password", async () => {
    const { auth, sent, email, login } = await setup();
    const phone = await login(PHONE);
    expect(await requestDeviceSwitch()).toMatchObject({ step: "email", error: expect.any(String) });
    expect((await logIn(start, form({ email, password: "wrong-pass" }))).blocked).toBeUndefined();
    expect(jar.size).toBe(0);
    expect(sent).toHaveLength(0);

    expect(await logIn(start, form({ email, password }))).toMatchObject({ step: "email", blocked: true, error: expect.stringContaining("another device") });
    expect(await requestDeviceSwitch()).toMatchObject({ step: "code", email });
    const wrong = sent[0].otp === "111111" ? "222222" : "111111";
    expect(await verifyLoginCode(start, form({ otp: wrong }))).toMatchObject({ step: "code", error: expect.any(String) });
    expect(await auth.api.getSession({ headers: phone })).not.toBeNull();

    expect(await verifyLoginCode(start, form({ otp: sent[0].otp }))).toMatchObject({ step: "done", goTo: "/student" });
    expect(await auth.api.getSession({ headers: phone })).toBeNull();
    expect(await sessions().countDocuments()).toBe(1);
  });

  it("an admin can see where a student is logged in and log them out, but not a teacher", async () => {
    const { auth, id, login } = await setup();
    const actor = { id: new mongoose.Types.ObjectId().toString(), role: "admin" as const };
    expect(await activeLogin(id)).toBeNull();
    const phone = await login(PHONE);
    expect(await activeLogin(id)).toMatchObject({ device: "Chrome on Android" });
    await signOutStudent(id, actor);
    expect(await auth.api.getSession({ headers: phone })).toBeNull();
    expect(await AuditLog.countDocuments({ action: "user.signed_out" })).toBe(1);
    await login(LAPTOP);
    await expect(signOutStudent(await addUser(auth, "t@x.com", "teacher"), actor)).rejects.toThrow();
  });

  it("the launch script logs out students only", async () => {
    const { auth, login } = await setup();
    await addUser(auth, "t@x.com", "teacher");
    await login(PHONE);
    const teacher = await login(LAPTOP, undefined, "t@x.com");
    expect(await signOutAllStudents(mongoose.connection.db!)).toBe(1);
    expect(await auth.api.getSession({ headers: teacher })).not.toBeNull();
  });
});
