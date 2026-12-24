"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { listExamCategories } from "@/lib/content/catalog";
import { todayInIndia } from "./age";
import { clientIp, getAuth, THROTTLE_MESSAGES, type Auth } from "./auth";
import { registerStudent, requestOtp, resetPassword, signInWithPassword, verifyOtp } from "./flows";
import { passwordSchema } from "./password-rules";
import type { AdminFormState } from "@/lib/admin/form-data";
import { changeOwnPassword, checkPassword, hashPassword, replaceTemporaryPassword } from "./passwords";
import { registrationSchema } from "./registration-schema";
import { dashboardPathFor, safeNextPath, type Role } from "./roles";
import { getCurrentUser } from "./session";
import { codeForBrowser } from "./testing-codes";
import { openTicket, sealTicket, TICKET_COOKIE, TICKET_SECONDS, type Ticket } from "./ticket";

export type OtpFormState = {
  step: "email" | "code" | "done";
  email?: string;
  message?: string;
  error?: string;
  fieldErrors?: Record<string, string>;
  /** Set after a successful login: where the browser should go next. */
  goTo?: string;
  /** The password was right, but the student is logged in on another device. */
  blocked?: boolean;
  /** Signing up with an email that already has an account. */
  accountExists?: boolean;
  /** Testing only, see testing-codes.ts. */
  testCode?: string;
};

const emailSchema = z.string().trim().toLowerCase().pipe(z.email());
const otpSchema = z.string().trim().regex(/^\d{6}$/);

async function requestHeaders(): Promise<Headers> {
  return new Headers(await headers());
}

const ALREADY_SENT = "We sent you a code less than a minute ago. Enter it below.";
const EXPIRED = "This took too long. Please go back and start again.";

async function saveTicket(auth: Auth, ticket: Omit<Ticket, "exp">): Promise<void> {
  const value = await sealTicket(String((await auth.$context).secret), ticket);
  (await cookies()).set(TICKET_COOKIE, value, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: TICKET_SECONDS });
}

async function readTicket(auth: Auth): Promise<Ticket | null> {
  return openTicket(String((await auth.$context).secret), (await cookies()).get(TICKET_COOKIE)?.value);
}

/** Logging in: email and password. Codes are only for signing up, a forgotten password, and leaving a device that is out of reach. */
export async function logIn(_prev: OtpFormState, fd: FormData): Promise<OtpFormState> {
  const email = emailSchema.safeParse(fd.get("email"));
  const password = String(fd.get("password") ?? "");
  if (!email.success) return { step: "email", error: "Enter a valid email address." };
  if (!password) return { step: "email", email: email.data, error: "Enter your password." };
  const auth = await getAuth();
  const h = await requestHeaders();
  const input = { email: email.data, password: password.slice(0, 128) };
  const checked = await checkPassword(auth, input, clientIp(h));
  if (!checked.ok) return { step: "email", email: email.data, error: checked.message };
  const res = await signInWithPassword(auth, input, h);
  if (!res.ok) {
    if (res.blocked) await saveTicket(auth, { email: email.data, purpose: "switch" });
    return { step: "email", email: email.data, error: res.message, blocked: res.blocked };
  }
  return finish(email.data, res.role, fd);
}

/** "Can't reach that device?": emails a code that logs the other device out. Works only after the right password. */
export async function requestDeviceSwitch(): Promise<OtpFormState> {
  const auth = await getAuth();
  const ticket = await readTicket(auth);
  if (ticket?.purpose !== "switch") return { step: "email", error: "This took too long. Please log in again." };
  const { email } = ticket;
  const sent = await requestOtp(auth, email, await requestHeaders());
  if (!sent.ok && sent.message !== THROTTLE_MESSAGES.too_soon) return { step: "email", email, error: sent.message };
  const message = `We've sent a 6-digit code to ${email}. Entering it logs you out on the other device.`;
  return { step: "code", email, message: sent.ok ? message : ALREADY_SENT, testCode: await codeForBrowser(auth, email, "switch") };
}

export type ChangePasswordState = { error?: string; done?: boolean };

/** The pop-up after logging in with a temporary password: the person chooses their own. */
export async function changeTemporaryPassword(_prev: ChangePasswordState, fd: FormData): Promise<ChangePasswordState> {
  const user = await getCurrentUser();
  if (!user) return { error: "Your session has ended. Please log in again." };
  if (!user.mustChangePassword) return { done: true };
  const password = passwordSchema.safeParse(fd.get("password"));
  if (!password.success) return { error: password.error.issues[0].message };
  if (password.data !== fd.get("confirm")) return { error: "The two passwords don't match." };
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await requestHeaders() });
  if (!session) return { error: "Your session has ended. Please log in again." };
  const res = await replaceTemporaryPassword(auth, user.id, password.data, session.session.token);
  return res.ok ? { done: true } : { error: res.message };
}

/** "Resend code". The address comes from the first step, never from the form, so a code can't be requested without it. */
export async function resendCode(_prev: OtpFormState, fd: FormData): Promise<OtpFormState> {
  const auth = await getAuth();
  const ticket = await readTicket(auth);
  if (!ticket) return { step: "code", email: String(fd.get("email") ?? ""), error: EXPIRED };
  const sent = await requestOtp(auth, ticket.email, await requestHeaders());
  if (!sent.ok) return { step: "code", email: ticket.email, error: sent.message };
  return { step: "code", email: ticket.email, message: "We've sent a new code. It is valid for 10 minutes.", testCode: await codeForBrowser(auth, ticket.email, ticket.purpose) };
}

/** The last step of signing up (the code proves the address, then the password chosen there is saved) or of switching device. */
export async function verifyLoginCode(_prev: OtpFormState, fd: FormData): Promise<OtpFormState> {
  const auth = await getAuth();
  const ticket = await readTicket(auth);
  if (ticket?.purpose !== "register" && ticket?.purpose !== "switch") return { step: "code", email: String(fd.get("email") ?? ""), error: EXPIRED };
  const otp = otpSchema.safeParse(fd.get("otp"));
  if (!otp.success) return { step: "code", email: ticket.email, error: "Enter the 6-digit code from the email." };
  const res = await verifyOtp(auth, { email: ticket.email, otp: otp.data, passwordHash: ticket.passwordHash }, await requestHeaders());
  if (!res.ok) return { step: "code", email: ticket.email, error: res.message };
  return finish(ticket.email, res.role, fd);
}

/** "Forgot password": an emailed code, then a new password. */
export async function requestPasswordReset(_prev: OtpFormState, fd: FormData): Promise<OtpFormState> {
  const email = emailSchema.safeParse(fd.get("email"));
  if (!email.success) return { step: "email", error: "Enter a valid email address." };
  const auth = await getAuth();
  const sent = await requestOtp(auth, email.data, await requestHeaders());
  if (!sent.ok && sent.message !== THROTTLE_MESSAGES.too_soon) return { step: "email", email: email.data, error: sent.message };
  await saveTicket(auth, { email: email.data, purpose: "reset" });
  return { step: "code", email: email.data, message: sent.ok ? "If an account exists for this email, we've sent a 6-digit code. It is valid for 10 minutes." : ALREADY_SENT, testCode: await codeForBrowser(auth, email.data, "reset") };
}

export async function submitNewPassword(_prev: OtpFormState, fd: FormData): Promise<OtpFormState> {
  const auth = await getAuth();
  const ticket = await readTicket(auth);
  if (ticket?.purpose !== "reset") return { step: "code", email: String(fd.get("email") ?? ""), error: EXPIRED };
  const otp = otpSchema.safeParse(fd.get("otp"));
  if (!otp.success) return { step: "code", email: ticket.email, error: "Enter the 6-digit code from the email." };
  const password = passwordSchema.safeParse(fd.get("password"));
  if (!password.success) return { step: "code", email: ticket.email, error: password.error.issues[0].message };
  const res = await resetPassword(auth, { email: ticket.email, otp: otp.data, password: password.data }, await requestHeaders());
  if (!res.ok) return { step: "code", email: ticket.email, error: res.message };
  return finish(ticket.email, res.role, fd);
}

async function finish(email: string, role: Role, fd: FormData): Promise<OtpFormState> {
  (await cookies()).delete(TICKET_COOKIE);
  // Not redirect(): Next remembers that this page sent the signed-out visitor to /login and would replay it, so the
  // student would land back on the login page. The code step does a full page load instead.
  return { step: "done", email, goTo: safeNextPath(String(fd.get("next") ?? "")) ?? dashboardPathFor(role) };
}

export async function submitRegistration(_prev: OtpFormState, fd: FormData): Promise<OtpFormState> {
  const categories = await listExamCategories();
  const schema = registrationSchema({ examSlugs: categories.map((c) => c.slug), today: todayInIndia() });
  const parsed = schema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) {
    const fieldErrors = Object.fromEntries(
      Object.entries(z.flattenError(parsed.error).fieldErrors).map(([k, v]) => [k, (v as string[] | undefined)?.[0] ?? "Invalid"]),
    );
    return { step: "email", error: "Please correct the highlighted fields.", fieldErrors };
  }
  const auth = await getAuth();
  const reg = await registerStudent(auth, parsed.data);
  if (!reg.ok) return { step: "email", error: "An account already exists with this email. Please log in instead.", accountExists: true };
  await saveTicket(auth, { email: parsed.data.email, purpose: "register", passwordHash: await hashPassword(auth, parsed.data.password) });
  const sent = await requestOtp(auth, parsed.data.email, await requestHeaders());
  if (!sent.ok) return { step: "code", email: parsed.data.email, error: sent.message };
  return { step: "code", email: parsed.data.email, message: `We've sent a 6-digit code to ${parsed.data.email}. It is valid for 10 minutes.`, testCode: await codeForBrowser(auth, parsed.data.email, "register") };
}

export async function signOut(): Promise<void> {
  const auth = await getAuth();
  await auth.api.signOut({ headers: await requestHeaders() });
  redirect("/");
}

/** Settings: change the password, after the current one is checked. Other devices are signed out. */
export async function changePasswordAction(_prev: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const user = await getCurrentUser();
  if (!user) return { error: "Your session has ended. Please log in again." };
  const password = passwordSchema.safeParse(fd.get("password"));
  if (!password.success) return { error: "Please correct the highlighted fields.", fieldErrors: { password: password.error.issues[0].message } };
  if (password.data !== fd.get("confirm")) return { error: "Please correct the highlighted fields.", fieldErrors: { confirm: "The two passwords don't match." } };
  const auth = await getAuth();
  const h = await requestHeaders();
  const session = await auth.api.getSession({ headers: h });
  if (!session) return { error: "Your session has ended. Please log in again." };
  const res = await changeOwnPassword(auth, user, { current: String(fd.get("current") ?? ""), password: password.data }, clientIp(h), session.session.token);
  if (!res.ok) return { error: "Please correct the highlighted fields.", fieldErrors: { [res.field]: res.message } };
  return { ok: true, at: Date.now(), message: "Password changed. Other devices have been signed out." };
}
