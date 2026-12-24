import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { nextCookies } from "better-auth/next-js";
import { emailOTP } from "better-auth/plugins/email-otp";
import type { Db } from "mongodb";
import { connectDB } from "@/lib/db/connect";
import { otpEmail } from "@/lib/email/templates";
import { sendEmail } from "@/lib/email/send";
import { checkOtpSendAllowed } from "./otp-throttle";
import { claimLogin, ensureSingleLoginIndex } from "./single-login";
import { rememberCode } from "./testing-codes";

export const THROTTLE_MESSAGES = {
  too_soon: "Please wait a minute before asking for another code.",
  hourly_limit: "Too many codes requested for this email. Please try again in an hour.",
  ip_limit: "Too many requests from your network. Please try again later.",
} as const;

export function clientIp(headers: Headers | undefined): string {
  return headers?.get("x-nf-client-connection-ip") ?? headers?.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}

type CreateAuthOptions = {
  db: Db;
  sendOtp: (args: { email: string; otp: string }) => Promise<void>;
  /** Adds the nextCookies plugin so Server Actions can set the session cookie. Off in unit tests. */
  nextjs?: boolean;
  baseURL?: string;
  secret?: string;
};

export function createAuth(opts: CreateAuthOptions) {
  return betterAuth({
    baseURL: opts.baseURL ?? process.env.BETTER_AUTH_URL ?? process.env.NEXT_PUBLIC_SITE_URL,
    secret: opts.secret ?? process.env.BETTER_AUTH_SECRET,
    database: mongodbAdapter(opts.db, { transaction: false }),
    user: {
      modelName: "users",
      additionalFields: {
        role: { type: "string", required: false, defaultValue: "student", input: false },
        status: { type: "string", required: false, defaultValue: "active", input: false },
        mobile: { type: "string", required: false, input: false },
        city: { type: "string", required: false, input: false },
        state: { type: "string", required: false, input: false },
        qualification: { type: "string", required: false, input: false },
        stream: { type: "string", required: false, input: false },
        targetExam: { type: "string", required: false, input: false },
        targetYear: { type: "number", required: false, input: false },
        coursePreference: { type: "string", required: false, input: false },
        dateOfBirth: { type: "string", required: false, input: false },
        address: { type: "string", required: false, input: false },
        pincode: { type: "string", required: false, input: false },
        termsAcceptedAt: { type: "date", required: false, input: false },
        /** Set when an admin gives the account a temporary password; the dashboard then asks for a new one. */
        mustChangePassword: { type: "boolean", required: false, defaultValue: false, input: false },
      },
    },
    // Logging in is email and password (lib/auth/actions.ts). Accounts are made only by the site's own forms.
    emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 8, maxPasswordLength: 128 },
    session: {
      modelName: "sessions",
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
      // The student's id, unique in the database: see single-login.ts. Empty for staff.
      additionalFields: { singleLogin: { type: "string", required: false, input: false, returned: false } },
    },
    verification: { modelName: "verifications" },
    account: { modelName: "accounts" },
    rateLimit: { storage: "database", modelName: "authRateLimits", customRules: { "/sign-in/email-otp": { window: 60, max: 10 } } },
    advanced: { cookiePrefix: "aimers", ipAddress: { ipAddressHeaders: ["x-nf-client-connection-ip", "x-forwarded-for"] } },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/email-otp/send-verification-otp") return;
        const email = String((ctx.body as { email?: unknown } | undefined)?.email ?? "").toLowerCase();
        const check = await checkOtpSendAllowed(email, clientIp(ctx.headers));
        if (!check.ok) {
          throw new APIError("TOO_MANY_REQUESTS", { code: `OTP_${check.reason.toUpperCase()}`, message: THROTTLE_MESSAGES[check.reason] });
        }
      }),
    },
    databaseHooks: {
      session: {
        create: {
          before: async (session, ctx) => {
            const user = await ctx?.context.internalAdapter.findUserById(session.userId);
            if ((user as { status?: string } | null)?.status === "suspended") return false;
            if (!ctx || !user) return; // made by a script (load tests), not by someone logging in
            const browserToken = (await ctx.getSignedCookie(ctx.context.authCookies.sessionToken.name, ctx.context.secret)) || null;
            const provedEmail = ctx.path === "/sign-in/email-otp";
            return { data: { ...session, ...(await claimLogin(opts.db, user, { browserToken, provedEmail })) } };
          },
        },
      },
    },
    plugins: [
      emailOTP({
        otpLength: 6,
        expiresIn: 600,
        allowedAttempts: 5,
        storeOTP: "hashed",
        disableSignUp: true,
        sendVerificationOTP: async ({ email, otp }) => {
          rememberCode(email, otp);
          await opts.sendOtp({ email, otp });
        },
      }),
      ...(opts.nextjs === false ? [] : [nextCookies()]),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
export type AuthUser = Auth["$Infer"]["Session"]["user"];

const g = globalThis as unknown as { _aimersAuth?: Promise<Auth> };

/** App singleton. Shares the Mongoose connection's database so there is only one connection pool. */
export function getAuth(): Promise<Auth> {
  g._aimersAuth ??= connectDB()
    .then(async (m) => {
      const db = m.connection.db!;
      // Logging in still checks for another device without the index, so a failure here must not take the site down.
      await ensureSingleLoginIndex(db).catch((err) => console.error("single-login index could not be created", err));
      return createAuth({ db, sendOtp: ({ email, otp }) => sendEmail({ to: email, ...otpEmail(otp) }) });
    })
    .catch((err) => {
      g._aimersAuth = undefined;
      throw err;
    });
  return g._aimersAuth;
}
