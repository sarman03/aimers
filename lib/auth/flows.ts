import mongoose from "mongoose";
import { isAPIError } from "better-auth/api";
import { enqueueEmails } from "@/lib/email/queue";
import { welcomeEmail } from "@/lib/email/templates";
import { absoluteUrl } from "@/lib/seo";
import type { Auth } from "./auth";
import { isMinor, todayInIndia } from "./age";
import { hashPassword, savePasswordHash } from "./passwords";
import { requestGuardianConsent } from "./guardian-consent";
import { isRole, type Role } from "./roles";
import type { RegistrationInput } from "./registration-schema";

const OTP_MESSAGES: Record<string, string> = {
  INVALID_OTP: "That code is not correct. Check the latest email and try again.",
  OTP_EXPIRED: "That code has expired. Please request a new one.",
  TOO_MANY_ATTEMPTS: "Too many wrong attempts. Please request a new code.",
};
const GENERIC = "We couldn't sign you in. Please try again.";
const SUSPENDED = "This account is suspended. Please contact Aimers support.";

/** Creates (or refreshes, if never verified) a student. The account becomes verified only after the email code. */
export async function registerStudent(
  auth: Auth,
  input: RegistrationInput,
  now: Date = new Date(),
): Promise<{ ok: true } | { ok: false; reason: "already_registered" }> {
  const ctx = await auth.$context;
  const existing = await ctx.internalAdapter.findUserByEmail(input.email);
  if (existing?.user.emailVerified) return { ok: false, reason: "already_registered" };

  const fields = {
    name: input.name,
    mobile: input.mobile,
    city: input.city,
    state: input.state,
    qualification: input.qualification,
    targetExam: input.targetExam,
    targetYear: input.targetYear,
    coursePreference: input.coursePreference ?? null,
    dateOfBirth: input.dateOfBirth,
    guardianName: input.guardianName ?? null,
    guardianEmail: input.guardianEmail ?? null,
    termsAcceptedAt: now,
  };
  if (existing) await ctx.internalAdapter.updateUser(existing.user.id, fields);
  else await ctx.internalAdapter.createUser({ ...fields, email: input.email, emailVerified: false, role: "student", status: "active" }, { method: "email-otp" });
  return { ok: true };
}

export async function requestOtp(auth: Auth, email: string, headers: Headers): Promise<{ ok: true } | { ok: false; message: string }> {
  try {
    await auth.api.sendVerificationOTP({ body: { email: email.trim().toLowerCase(), type: "sign-in" }, headers });
    return { ok: true };
  } catch (err) {
    if (isAPIError(err) && err.statusCode === 429) return { ok: false, message: err.message };
    console.error("requestOtp failed", err);
    return { ok: false, message: "We couldn't send the code. Please try again in a minute." };
  }
}

export async function verifyOtp(
  auth: Auth,
  /** passwordHash: the password to save now that the code has proved who this is (sign-up and password reset). */
  input: { email: string; otp: string; passwordHash?: string },
  headers: Headers,
): Promise<{ ok: true; role: Role; userId: string; token: string; headers: Headers } | { ok: false; message: string }> {
  const email = input.email.trim().toLowerCase();
  const ctx = await auth.$context;
  const found = await ctx.internalAdapter.findUserByEmail(email);
  if ((found?.user as { status?: string } | undefined)?.status === "suspended") return { ok: false, message: SUSPENDED };

  let result: { headers: Headers; token: string; user: Record<string, unknown> & { id: string; name: string } };
  try {
    const res = await auth.api.signInEmailOTP({ body: { email, otp: input.otp.trim() }, headers, returnHeaders: true });
    result = { headers: res.headers, token: res.response.token, user: res.response.user as Record<string, unknown> & { id: string; name: string } };
  } catch (err) {
    const code = isAPIError(err) ? String((err.body as { code?: string } | undefined)?.code ?? "") : "";
    if (!code) console.error("verifyOtp failed", err);
    return { ok: false, message: OTP_MESSAGES[code] ?? GENERIC };
  }

  const { user } = result;
  if (input.passwordHash) await savePasswordHash(auth, user.id, input.passwordHash);
  const role = await afterSignIn(user);
  // First successful sign-in of a newly registered student: send the welcome email (queued, so it never slows login).
  if (role === "student" && found && !found.user.emailVerified) {
    await enqueueEmails([{ kind: "welcome", to: email, ...welcomeEmail({ studentName: user.name, link: absoluteUrl("/student") }) }]).catch((err) =>
      console.error("welcome email could not be queued", err),
    );
  }
  return { ok: true, role, userId: user.id, token: result.token, headers: result.headers };
}

type SignedInUser = Record<string, unknown> & { id: string; name: string };

/** After any sign-in: a student under 18 without a guardian's consent gets the consent email sent (again). */
async function afterSignIn(user: SignedInUser): Promise<Role> {
  const role = isRole(user.role) ? user.role : "student";
  if (role === "student" && isMinor(user.dateOfBirth as string | undefined, todayInIndia()) && !user.guardianConsentAt) {
    await requestGuardianConsent({
      id: user.id,
      name: user.name,
      guardianName: user.guardianName as string | null,
      guardianEmail: user.guardianEmail as string | null,
    });
  }
  return role;
}

/** Logs in with email and password; checkPassword has already checked both. Sets the session cookie. */
export async function signInWithPassword(auth: Auth, input: { email: string; password: string }, headers: Headers): Promise<{ ok: true; role: Role } | { ok: false; message: string }> {
  try {
    const res = await auth.api.signInEmail({ body: { email: input.email, password: input.password }, headers });
    return { ok: true, role: await afterSignIn(res.user as SignedInUser) };
  } catch (err) {
    console.error("signInWithPassword failed", err);
    return { ok: false, message: GENERIC };
  }
}

/** Sets a new password with an emailed code, logs in here and signs out every other device. */
export async function resetPassword(auth: Auth, input: { email: string; otp: string; password: string }, headers: Headers) {
  const res = await verifyOtp(auth, { email: input.email, otp: input.otp, passwordHash: await hashPassword(auth, input.password) }, headers);
  if (res.ok) {
    await mongoose.connection.db!.collection("sessions").deleteMany({
      userId: { $in: [res.userId, new mongoose.Types.ObjectId(res.userId)] } as never,
      token: { $ne: res.token },
    });
  }
  return res;
}
