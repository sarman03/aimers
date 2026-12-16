import mongoose from "mongoose";
import { createAuth, type Auth } from "@/lib/auth/auth";

export function makeTestAuth(): { auth: Auth; sent: { email: string; otp: string }[] } {
  const sent: { email: string; otp: string }[] = [];
  const auth = createAuth({
    db: mongoose.connection.db!,
    sendOtp: async (m) => void sent.push(m),
    nextjs: false,
    baseURL: "http://localhost:3000",
    secret: "test-secret-test-secret-test-secret-123",
  });
  return { auth, sent };
}

/** Turns a Set-Cookie response header into a Cookie request header. */
export function cookieFrom(res: Headers): Headers {
  const cookies = res.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  return new Headers({ cookie: cookies });
}
