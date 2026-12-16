import { z } from "zod";
import { connectDB } from "@/lib/db/connect";
import { Enquiry } from "@/lib/db/models";
import { checkRateLimit } from "@/lib/rate-limit";
import { enquirySchema, type EnquiryInput } from "./schema";

export type CreateEnquiryResult =
  | { ok: true }
  | { ok: false; reason: "invalid"; fieldErrors: Partial<Record<keyof EnquiryInput, string>> }
  | { ok: false; reason: "rate_limited" };

export async function createEnquiry(raw: unknown, ctx: { ip: string }): Promise<CreateEnquiryResult> {
  const record = (raw ?? {}) as Record<string, unknown>;
  if (typeof record.website === "string" && record.website.trim() !== "") return { ok: true }; // honeypot

  const parsed = enquirySchema.safeParse(record);
  if (!parsed.success) {
    const flat = z.flattenError(parsed.error).fieldErrors as Record<string, string[] | undefined>;
    const fieldErrors: Partial<Record<keyof EnquiryInput, string>> = {};
    for (const [k, msgs] of Object.entries(flat)) if (msgs?.[0]) fieldErrors[k as keyof EnquiryInput] = msgs[0];
    return { ok: false, reason: "invalid", fieldErrors };
  }

  await connectDB();
  const limit = Number(process.env.ENQUIRY_IP_HOURLY_LIMIT ?? 5) || 5;
  if (!(await checkRateLimit(`enquiry:${ctx.ip}`, limit, 3600))) return { ok: false, reason: "rate_limited" };

  await Enquiry.create({ ...parsed.data, email: parsed.data.email ?? null });
  return { ok: true };
}
