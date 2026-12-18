"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { listExamCategories } from "@/lib/content/catalog";
import { todayInIndia } from "./age";
import { clientIp, getAuth } from "./auth";
import { registerStudent, requestOtp, verifyOtp } from "./flows";
import { confirmGuardianConsent } from "./guardian-consent";
import { registrationSchema } from "./registration-schema";
import { dashboardPathFor, safeNextPath } from "./roles";

export type OtpFormState = {
  step: "email" | "code" | "done";
  email?: string;
  message?: string;
  error?: string;
  fieldErrors?: Record<string, string>;
  /** Set after a successful login: where the browser should go next. */
  goTo?: string;
};

const emailSchema = z.string().trim().toLowerCase().pipe(z.email());
const otpSchema = z.string().trim().regex(/^\d{6}$/);

async function requestHeaders(): Promise<Headers> {
  return new Headers(await headers());
}

export async function requestLoginCode(_prev: OtpFormState, fd: FormData): Promise<OtpFormState> {
  const email = emailSchema.safeParse(fd.get("email"));
  if (!email.success) return { step: "email", error: "Enter a valid email address." };
  const res = await requestOtp(await getAuth(), email.data, await requestHeaders());
  if (!res.ok) return { step: fd.get("resend") ? "code" : "email", email: email.data, error: res.message };
  return { step: "code", email: email.data, message: "If an account exists for this email, we've sent a 6-digit code. It is valid for 10 minutes." };
}

export async function verifyLoginCode(_prev: OtpFormState, fd: FormData): Promise<OtpFormState> {
  const email = emailSchema.safeParse(fd.get("email"));
  const otp = otpSchema.safeParse(fd.get("otp"));
  if (!email.success) return { step: "email", error: "Enter a valid email address." };
  if (!otp.success) return { step: "code", email: email.data, error: "Enter the 6-digit code from the email." };
  const res = await verifyOtp(await getAuth(), { email: email.data, otp: otp.data }, await requestHeaders());
  if (!res.ok) return { step: "code", email: email.data, error: res.message };
  // Not redirect(): Next remembers that this page sent the signed-out visitor to /login and would replay it, so the
  // student would land back on the login page. The code step does a full page load instead.
  return { step: "done", email: email.data, goTo: safeNextPath(String(fd.get("next") ?? "")) ?? dashboardPathFor(res.role) };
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
  if (!reg.ok) return { step: "email", error: "This email is already registered. Please log in instead." };
  const sent = await requestOtp(auth, parsed.data.email, await requestHeaders());
  if (!sent.ok) return { step: "code", email: parsed.data.email, error: sent.message };
  return { step: "code", email: parsed.data.email, message: `We've sent a 6-digit code to ${parsed.data.email}. It is valid for 10 minutes.` };
}

export async function signOut(): Promise<void> {
  const auth = await getAuth();
  await auth.api.signOut({ headers: await requestHeaders() });
  redirect("/");
}

export async function confirmConsent(_prev: { done: boolean; error?: string }, fd: FormData): Promise<{ done: boolean; error?: string }> {
  const token = String(fd.get("token") ?? "");
  const ok = await confirmGuardianConsent(token, { ip: clientIp(await requestHeaders()) });
  return ok ? { done: true } : { done: false, error: "This link has expired or was already used." };
}
