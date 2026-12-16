import { connectDB } from "@/lib/db/connect";
import { RateLimit } from "@/lib/db/models";

/** Fixed-window counter stored in MongoDB (TTL-cleaned). Returns true while within the limit. */
export async function checkRateLimit(key: string, limit: number, windowSec: number): Promise<boolean> {
  await connectDB();
  const windowMs = windowSec * 1000;
  const bucket = Math.floor(Date.now() / windowMs);
  const doc = await RateLimit.findOneAndUpdate(
    { key: `${key}:${bucket}` },
    { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((bucket + 1) * windowMs) } },
    { upsert: true, returnDocument: "after" },
  ).lean();
  return (doc?.count ?? 1) <= limit;
}
