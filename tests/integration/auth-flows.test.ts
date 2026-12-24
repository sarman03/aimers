import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { cookieFrom, makeTestAuth } from "../helpers/auth";
import { DevEmail, EmailQueue } from "@/lib/db/models";
import { registerStudent, requestOtp, verifyOtp } from "@/lib/auth/flows";
import type { RegistrationInput } from "@/lib/auth/registration-schema";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const h = () => new Headers({ "x-forwarded-for": "10.0.0.2" });
const input: RegistrationInput = {
  name: "Asha", email: "asha@x.com", password: "asha-pass-1", mobile: "9876543210", city: "Ludhiana", state: "Punjab", qualification: "12th pass", stream: "Agriculture",
  targetExam: "pau-cet", targetYear: 2027, coursePreference: undefined, dateOfBirth: "2005-05-05", acceptTerms: true,
};

describe("auth flows", () => {
  it("registers, sends a code, verifies and signs in as a student", async () => {
    const { auth, sent } = makeTestAuth();
    expect(await registerStudent(auth, input)).toEqual({ ok: true });
    expect(await requestOtp(auth, "asha@x.com", h())).toEqual({ ok: true });
    const res = await verifyOtp(auth, { email: "asha@x.com", otp: sent[0].otp }, h());
    expect(res).toMatchObject({ ok: true, role: "student" });
    const session = await auth.api.getSession({ headers: cookieFrom((res as { headers: Headers }).headers) });
    expect(session?.user).toMatchObject({ email: "asha@x.com", mobile: "9876543210", targetExam: "pau-cet", emailVerified: true });
    expect(session?.user.termsAcceptedAt).toBeTruthy();
  });

  it("queues a welcome email on the first sign-in only", async () => {
    const { auth, sent } = makeTestAuth();
    await registerStudent(auth, input);
    await requestOtp(auth, input.email, h());
    await verifyOtp(auth, { email: input.email, otp: sent[0].otp }, h());
    const welcome = await EmailQueue.find({ kind: "welcome" }).lean();
    expect(welcome).toHaveLength(1);
    expect(welcome[0]).toMatchObject({ to: "asha@x.com", subject: "Welcome to Aimers", status: "queued" });
    await EmailQueue.deleteMany({});
    await mongoose.connection.db!.collection("otpthrottles").deleteMany({});
    await requestOtp(auth, input.email, h());
    const again = await verifyOtp(auth, { email: input.email, otp: sent.at(-1)!.otp }, h());
    expect(again).toMatchObject({ ok: true });
    expect(await EmailQueue.countDocuments({ kind: "welcome" })).toBe(0);
  });

  it("refuses to register an already verified email, but lets an unverified one re-register", async () => {
    const { auth, sent } = makeTestAuth();
    await registerStudent(auth, input);
    expect(await registerStudent(auth, { ...input, name: "Asha R" })).toEqual({ ok: true });
    await requestOtp(auth, input.email, h());
    await verifyOtp(auth, { email: input.email, otp: sent[0].otp }, h());
    expect(await registerStudent(auth, input)).toEqual({ ok: false, reason: "already_registered" });
  });

  it("gives friendly messages for wrong codes", async () => {
    const { auth, sent } = makeTestAuth();
    await registerStudent(auth, input);
    await requestOtp(auth, input.email, h());
    const wrong = sent[0].otp === "111111" ? "222222" : "111111";
    expect(await verifyOtp(auth, { email: input.email, otp: wrong }, h())).toEqual({
      ok: false,
      message: "That code is not correct. Check the latest email and try again.",
    });
  });

  it("returns the throttle message on a quick resend", async () => {
    const { auth } = makeTestAuth();
    await registerStudent(auth, input);
    await requestOtp(auth, input.email, h());
    expect(await requestOtp(auth, input.email, h())).toEqual({ ok: false, message: "Please wait a minute before asking for another code." });
  });

  it("signs in a student under 18 like anyone else, with no extra email", async () => {
    const { auth, sent } = makeTestAuth();
    await registerStudent(auth, { ...input, email: "kid@x.com", dateOfBirth: "2010-01-01" });
    await requestOtp(auth, "kid@x.com", h());
    expect(await verifyOtp(auth, { email: "kid@x.com", otp: sent[0].otp }, h())).toMatchObject({ ok: true, role: "student" });
    expect(await DevEmail.countDocuments({ to: { $ne: "kid@x.com" } })).toBe(0);
  });

  it("tells suspended users their account is suspended", async () => {
    const { auth, sent } = makeTestAuth();
    await registerStudent(auth, input);
    await requestOtp(auth, input.email, h());
    await mongoose.connection.db!.collection("users").updateOne({ email: input.email }, { $set: { status: "suspended" } });
    expect(await verifyOtp(auth, { email: input.email, otp: sent[0].otp }, h())).toEqual({
      ok: false,
      message: "This account is suspended. Please contact Aimers support.",
    });
  });
});
