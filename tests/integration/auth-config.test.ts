import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { cookieFrom, makeTestAuth } from "../helpers/auth";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const h = () => new Headers({ "x-forwarded-for": "10.0.0.1" });

describe("better auth config", () => {
  it("does not create accounts for unknown emails (sign-up disabled)", async () => {
    const { auth, sent } = makeTestAuth();
    await auth.api.sendVerificationOTP({ body: { email: "nobody@x.com", type: "sign-in" }, headers: h() });
    expect(sent).toHaveLength(0);
  });

  it("verifies an existing unverified user and returns a session with role", async () => {
    const { auth, sent } = makeTestAuth();
    const ctx = await auth.$context;
    await ctx.internalAdapter.createUser({ email: "s@x.com", name: "S", emailVerified: false, role: "student", status: "active" }, { method: "email-otp" });
    await auth.api.sendVerificationOTP({ body: { email: "s@x.com", type: "sign-in" }, headers: h() });
    expect(sent[0].otp).toMatch(/^\d{6}$/);
    const res = await auth.api.signInEmailOTP({ body: { email: "s@x.com", otp: sent[0].otp }, headers: h(), returnHeaders: true });
    const session = await auth.api.getSession({ headers: cookieFrom(res.headers) });
    expect(session?.user.emailVerified).toBe(true);
    expect(session?.user.role).toBe("student");
  });

  it("stores OTPs hashed", async () => {
    const { auth, sent } = makeTestAuth();
    const ctx = await auth.$context;
    await ctx.internalAdapter.createUser({ email: "h@x.com", name: "H", emailVerified: true }, { method: "email-otp" });
    await auth.api.sendVerificationOTP({ body: { email: "h@x.com", type: "sign-in" }, headers: h() });
    const raw = await mongoose.connection.db!.collection("verifications").findOne({});
    expect(raw).toBeTruthy();
    expect(JSON.stringify(raw)).not.toContain(sent[0].otp);
  });

  it("throttles a second send within 60 seconds", async () => {
    const { auth } = makeTestAuth();
    const ctx = await auth.$context;
    await ctx.internalAdapter.createUser({ email: "t@x.com", name: "T", emailVerified: true }, { method: "email-otp" });
    await auth.api.sendVerificationOTP({ body: { email: "t@x.com", type: "sign-in" }, headers: h() });
    await expect(auth.api.sendVerificationOTP({ body: { email: "t@x.com", type: "sign-in" }, headers: h() })).rejects.toMatchObject({
      status: "TOO_MANY_REQUESTS",
    });
  });

  it("blocks sessions for suspended users", async () => {
    const { auth, sent } = makeTestAuth();
    const ctx = await auth.$context;
    await ctx.internalAdapter.createUser({ email: "x@x.com", name: "X", emailVerified: true, status: "suspended" }, { method: "email-otp" });
    await auth.api.sendVerificationOTP({ body: { email: "x@x.com", type: "sign-in" }, headers: h() });
    await expect(auth.api.signInEmailOTP({ body: { email: "x@x.com", otp: sent[0].otp }, headers: h() })).rejects.toBeTruthy();
  });

  it("locks the code after 5 wrong attempts", async () => {
    const { auth, sent } = makeTestAuth();
    const ctx = await auth.$context;
    await ctx.internalAdapter.createUser({ email: "w@x.com", name: "W", emailVerified: true }, { method: "email-otp" });
    await auth.api.sendVerificationOTP({ body: { email: "w@x.com", type: "sign-in" }, headers: h() });
    const wrong = sent[0].otp === "000000" ? "111111" : "000000";
    for (let i = 0; i < 5; i++) {
      await expect(auth.api.signInEmailOTP({ body: { email: "w@x.com", otp: wrong }, headers: h() })).rejects.toBeTruthy();
    }
    await expect(auth.api.signInEmailOTP({ body: { email: "w@x.com", otp: sent[0].otp }, headers: h() })).rejects.toMatchObject({
      body: { code: "TOO_MANY_ATTEMPTS" },
    });
  });
});
