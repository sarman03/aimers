import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { sweepExpiredAttempts } from "@/lib/exams/attempts";

/** Called every few minutes by the scheduled function (netlify/functions/exam-sweep.mts) with the shared secret. */
export async function POST(req: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET is not set" }, { status: 503 });
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  if (got.length !== want.length || !timingSafeEqual(got, want)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  let total = 0;
  // Up to 5 batches of 200 per run keeps one call well inside a function's time limit.
  for (let i = 0; i < 5; i++) {
    const n = await sweepExpiredAttempts();
    total += n;
    if (n < 200) break;
  }
  if (total) console.info(`[exams] sweep finalised ${total} attempt(s)`);
  return NextResponse.json({ finalised: total });
}
