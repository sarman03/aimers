import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { cookieFrom, makeTestAuth } from "../helpers/auth";
import { registerStudent, requestOtp, resetPassword, verifyOtp } from "@/lib/auth/flows";
import { changeOwnPassword, checkPassword, hashPassword, hasPassword, replaceTemporaryPassword, savePasswordHash, setTemporaryPassword, WRONG_LOGIN } from "@/lib/auth/passwords";
import { openTicket, sealTicket, TICKET_SECONDS } from "@/lib/auth/ticket";
import { SHOW_CODES_IN_BROWSER } from "@/lib/auth/testing-codes";
import { registrationSchema } from "@/lib/auth/registration-schema";

// The form actions read the request's cookies and headers, which exist only inside Next. This stands in for a browser.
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
import { logIn, requestPasswordReset, resendCode, submitNewPassword, verifyLoginCode } from "@/lib/auth/actions";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(async () => {
  jar.clear();
  await clearTestDB();
});

const h = () => new Headers({ "x-forwarded-for": "10.0.0.3" });
const SECRET = "test-secret-test-secret-test-secret-123";
const form = (o: Record<string, string>) => Object.entries(o).reduce((f, [k, v]) => (f.set(k, v), f), new FormData());
const start = { step: "email" } as const;
const forgetThrottle = () => mongoose.connection.db!.collection("otpthrottles").deleteMany({});

function setup() {
  const t = makeTestAuth();
  current.auth = t.auth;
  return t;
}
async function makeUser(auth: ReturnType<typeof makeTestAuth>["auth"], email: string, password?: string, extra: Record<string, unknown> = {}) {
  const ctx = await auth.$context;
  const u = await ctx.internalAdapter.createUser({ email, name: "U", emailVerified: true, role: "student", status: "active", ...extra }, { method: "email-otp" });
  if (password) await savePasswordHash(auth, u.id, await hashPassword(auth, password));
  return u.id;
}

describe("passwords", () => {
  it("keeps the sign-up password once the code is verified, and stores it hashed", async () => {
    const { auth, sent } = setup();
    const input = registrationSchema({ examSlugs: ["pau-cet"], today: "2026-12-16" }).parse({
      name: "Asha", email: "asha@x.com", password: "asha-pass-1", mobile: "9876543210", city: "Ludhiana", state: "Punjab",
      qualification: "12th pass", stream: "Medical", targetExam: "pau-cet", targetYear: "2027", coursePreference: "", dateOfBirth: "2005-05-05", acceptTerms: "on",
    });
    await registerStudent(auth, input);
    expect(await checkPassword(auth, input, "ip")).toEqual({ ok: false, message: WRONG_LOGIN }); // not before the email is proved
    await requestOtp(auth, input.email, h());
    const res = await verifyOtp(auth, { email: input.email, otp: sent[0].otp, passwordHash: await hashPassword(auth, input.password) }, h());
    expect(res.ok).toBe(true);
    expect(await checkPassword(auth, input, "ip")).toEqual({ ok: true });
    expect(JSON.stringify(await mongoose.connection.db!.collection("accounts").find().toArray())).not.toContain("asha-pass-1");
  });

  it("gives one answer for unknown emails, missing and wrong passwords", async () => {
    const { auth } = setup();
    await makeUser(auth, "a@x.com", "right-pass");
    const bare = await makeUser(auth, "b@x.com");
    expect(await hasPassword(bare)).toBe(false);
    for (const email of ["a@x.com", "b@x.com", "nobody@x.com"]) {
      expect(await checkPassword(auth, { email, password: "wrong-pass" }, "ip")).toEqual({ ok: false, message: WRONG_LOGIN });
    }
  });

  it("says an account is suspended only after the right password", async () => {
    const { auth } = setup();
    await makeUser(auth, "s@x.com", "right-pass", { status: "suspended" });
    expect(await checkPassword(auth, { email: "s@x.com", password: "wrong-pass" }, "ip")).toMatchObject({ message: WRONG_LOGIN });
    expect(await checkPassword(auth, { email: "s@x.com", password: "right-pass" }, "ip")).toMatchObject({ ok: false, message: expect.stringContaining("suspended") });
  });

  it("blocks guessing after 10 tries, even with the right password", async () => {
    const { auth } = setup();
    await makeUser(auth, "a@x.com", "right-pass");
    for (let i = 0; i < 10; i++) await checkPassword(auth, { email: "a@x.com", password: "wrong-pass" }, "ip");
    expect(await checkPassword(auth, { email: "a@x.com", password: "right-pass" }, "ip")).toMatchObject({ ok: false, message: expect.stringContaining("Too many") });
  });

  it("sets a first password, then replaces it and signs out other devices only", async () => {
    const { auth, sent } = setup();
    const id = await makeUser(auth, "t@x.com");
    await requestOtp(auth, "t@x.com", h());
    const first = await resetPassword(auth, { email: "t@x.com", otp: sent[0].otp, password: "first-pass" }, h());
    expect(await hasPassword(id)).toBe(true);
    await forgetThrottle();
    await requestOtp(auth, "t@x.com", h());
    const second = await resetPassword(auth, { email: "t@x.com", otp: sent[1].otp, password: "second-pass" }, h());
    expect(await checkPassword(auth, { email: "t@x.com", password: "first-pass" }, "ip")).toMatchObject({ ok: false });
    expect(await checkPassword(auth, { email: "t@x.com", password: "second-pass" }, "ip")).toEqual({ ok: true });
    if (!first.ok || !second.ok) throw new Error("reset failed");
    expect(await auth.api.getSession({ headers: cookieFrom(first.headers) })).toBeNull();
    expect((await auth.api.getSession({ headers: cookieFrom(second.headers) }))?.user.email).toBe("t@x.com");
  });
});

describe("login forms", () => {
  it("logs in with email and password alone, with no code sent", async () => {
    const { auth, sent } = setup();
    await makeUser(auth, "a@x.com", "right-pass");
    expect(await logIn(start, form({ email: "a@x.com", password: "wrong-pass" }))).toMatchObject({ step: "email", error: WRONG_LOGIN });
    expect(await mongoose.connection.db!.collection("sessions").countDocuments()).toBe(0);
    expect(await logIn(start, form({ email: "A@x.com", password: "right-pass", next: "/student/tests" }))).toMatchObject({ step: "done", goTo: "/student/tests" });
    expect(await mongoose.connection.db!.collection("sessions").countDocuments()).toBe(1);
    expect(sent).toHaveLength(0);
  });

  it("refuses an account without a password, and a suspended one", async () => {
    const { auth } = setup();
    await makeUser(auth, "bare@x.com");
    await makeUser(auth, "s@x.com", "right-pass", { status: "suspended" });
    expect(await logIn(start, form({ email: "bare@x.com", password: "anything-1" }))).toMatchObject({ step: "email", error: WRONG_LOGIN });
    expect(await logIn(start, form({ email: "s@x.com", password: "right-pass" }))).toMatchObject({ step: "email", error: expect.stringContaining("suspended") });
    expect(await mongoose.connection.db!.collection("sessions").countDocuments()).toBe(0);
  });

  it("accepts a code only to finish signing up", async () => {
    const { auth, sent } = setup();
    await makeUser(auth, "a@x.com", "right-pass");
    expect((await resendCode(start, form({ email: "a@x.com" }))).error).toBeTruthy();
    expect(sent).toHaveLength(0);
    await requestOtp(auth, "a@x.com", h());
    expect(await verifyLoginCode(start, form({ email: "a@x.com", otp: sent[0].otp }))).toMatchObject({ step: "code", error: expect.any(String) });
    expect(await mongoose.connection.db!.collection("sessions").countDocuments()).toBe(0);
  });

  it("logs in with a temporary password, which must then be replaced by a different one", async () => {
    const { auth } = setup();
    const id = await makeUser(auth, "t@x.com", "old-pass-1", { role: "teacher" });
    const temp = await setTemporaryPassword(auth, id);
    expect(await logIn(start, form({ email: "t@x.com", password: "old-pass-1" }))).toMatchObject({ error: WRONG_LOGIN });
    expect(await logIn(start, form({ email: "t@x.com", password: temp }))).toMatchObject({ step: "done", goTo: "/teacher" });
    const users = mongoose.connection.db!.collection("users");
    expect(await users.findOne({ email: "t@x.com" })).toMatchObject({ mustChangePassword: true });
    const session = await mongoose.connection.db!.collection("sessions").findOne();
    expect(await replaceTemporaryPassword(auth, id, temp, session!.token)).toMatchObject({ ok: false });
    await logIn(start, form({ email: "t@x.com", password: temp })); // a second device
    expect(await replaceTemporaryPassword(auth, id, "my-own-pass", session!.token)).toEqual({ ok: true });
    expect(await users.findOne({ email: "t@x.com" })).toMatchObject({ mustChangePassword: false });
    expect(await mongoose.connection.db!.collection("sessions").find().map((x) => x.token).toArray()).toEqual([session!.token]);
    expect(await checkPassword(auth, { email: "t@x.com", password: "my-own-pass" }, "ip")).toEqual({ ok: true });
  });

  it("Settings changes the password after checking the current one, and signs out other devices", async () => {
    const { auth } = setup();
    const id = await makeUser(auth, "s@x.com", "old-pass-1", { role: "teacher" }); // students can't have a second device
    await logIn(start, form({ email: "s@x.com", password: "old-pass-1" }));
    await logIn(start, form({ email: "s@x.com", password: "old-pass-1" })); // a second device
    const sessions = mongoose.connection.db!.collection("sessions");
    const keep = (await sessions.findOne())!.token;
    const me = { id, email: "s@x.com" };
    expect(await changeOwnPassword(auth, me, { current: "wrong-pass", password: "new-pass-1" }, "ip", keep)).toEqual({ ok: false, field: "current", message: "That isn't your current password." });
    expect(await changeOwnPassword(auth, me, { current: "old-pass-1", password: "old-pass-1" }, "ip", keep)).toMatchObject({ ok: false, field: "password" });
    expect(await changeOwnPassword(auth, me, { current: "old-pass-1", password: "new-pass-1" }, "ip", keep)).toEqual({ ok: true });
    expect(await sessions.find().map((x) => x.token).toArray()).toEqual([keep]);
    expect(await checkPassword(auth, { email: "s@x.com", password: "new-pass-1" }, "ip")).toEqual({ ok: true });
    expect(await checkPassword(auth, { email: "s@x.com", password: "old-pass-1" }, "ip")).toEqual({ ok: false, message: WRONG_LOGIN });
  });

  it("does not let a forgot-password code log in without a new password", async () => {
    const { auth, sent } = setup();
    await makeUser(auth, "a@x.com", "right-pass");
    expect(await requestPasswordReset(start, form({ email: "a@x.com" }))).toMatchObject({ step: "code" });
    expect((await verifyLoginCode(start, form({ otp: sent[0].otp }))).step).toBe("code");
    expect(await submitNewPassword(start, form({ otp: sent[0].otp, password: "short" }))).toMatchObject({ step: "code", error: "Use at least 8 characters" });
    expect(await submitNewPassword(start, form({ otp: sent[0].otp, password: "a-new-pass" }))).toMatchObject({ step: "done", goTo: "/student" });
  });

  it("answers the same for an unknown email on the forgot-password form", async () => {
    const { auth, sent } = setup();
    await makeUser(auth, "a@x.com");
    const known = await requestPasswordReset(start, form({ email: "a@x.com" }));
    const unknown = await requestPasswordReset(start, form({ email: "b@x.com" }));
    expect(unknown.message).toBe(known.message);
    expect(sent).toHaveLength(1);
  });
});

describe.runIf(SHOW_CODES_IN_BROWSER)("codes in the browser console (testing only)", () => {
  it("shows a reset code, but never for an admin's password reset", async () => {
    const { auth, sent } = setup();
    await makeUser(auth, "boss@x.com", "right-pass", { role: "admin" });
    await makeUser(auth, "kid@x.com", "right-pass");
    expect((await requestPasswordReset(start, form({ email: "kid@x.com" }))).testCode).toBe(sent[0].otp);
    jar.clear();
    expect((await requestPasswordReset(start, form({ email: "boss@x.com" }))).testCode).toBeUndefined();
    await forgetThrottle();
    expect((await requestPasswordReset(start, form({ email: "boss@x.com" }))).testCode).toBeUndefined();
    await forgetThrottle();
    expect((await resendCode(start, form({}))).testCode).toBeUndefined();
    expect(sent).toHaveLength(4);
  });
});

describe("login step cookie", () => {
  it("opens only with the same secret, unchanged and in time", async () => {
    const value = await sealTicket(SECRET, { email: "a@x.com", purpose: "register" }, 0);
    expect(await openTicket(SECRET, value, 1000)).toMatchObject({ email: "a@x.com", purpose: "register" });
    expect(await openTicket(SECRET, value, TICKET_SECONDS * 1000)).toBeNull();
    expect(await openTicket("another-secret-another-secret-123456", value, 1000)).toBeNull();
    expect(await openTicket(SECRET, value.slice(0, -2) + (value.endsWith("00") ? "11" : "00"), 1000)).toBeNull();
    expect(await openTicket(SECRET, undefined)).toBeNull();
  });
});
