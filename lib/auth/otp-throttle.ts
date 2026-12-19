import { connectDB } from "@/lib/db/connect";
import { OtpThrottle } from "@/lib/db/models";
import { checkRateLimit } from "@/lib/rate-limit";

export const OTP_RESEND_GAP_SEC = 60;
export const OTP_MAX_PER_HOUR = 10;
const HOUR_MS = 3_600_000;

export function ipHourlyLimit(): number {
  return Number(process.env.OTP_IP_HOURLY_LIMIT) || 30;
}

export type OtpSendCheck = { ok: true } | { ok: false; reason: "too_soon" | "hourly_limit" | "ip_limit"; retryAfterSec: number };

/** Records the send when allowed. Spec §6.2: 60 s between resends, 10 per address per hour, plus a per-IP cap. */
export async function checkOtpSendAllowed(email: string, ip: string, now: Date = new Date()): Promise<OtpSendCheck> {
  await connectDB();
  const key = email.trim().toLowerCase();
  const doc = await OtpThrottle.findOne({ email: key }).lean();
  const sends = (doc?.sends ?? []) as unknown as Date[];
  const recent = sends.filter((d) => now.getTime() - d.getTime() < HOUR_MS);
  const last = recent.at(-1);

  if (last) {
    const sinceMs = now.getTime() - last.getTime();
    if (sinceMs < OTP_RESEND_GAP_SEC * 1000) {
      return { ok: false, reason: "too_soon", retryAfterSec: Math.ceil((OTP_RESEND_GAP_SEC * 1000 - sinceMs) / 1000) };
    }
  }
  if (recent.length >= OTP_MAX_PER_HOUR) {
    return { ok: false, reason: "hourly_limit", retryAfterSec: Math.ceil((recent[0].getTime() + HOUR_MS - now.getTime()) / 1000) };
  }
  if (!(await checkRateLimit(`otp-ip:${ip}`, ipHourlyLimit(), 3600))) {
    return { ok: false, reason: "ip_limit", retryAfterSec: 3600 };
  }

  await OtpThrottle.updateOne(
    { email: key },
    { $set: { sends: [...recent, now], expiresAt: new Date(now.getTime() + HOUR_MS) } },
    { upsert: true },
  );
  return { ok: true };
}
