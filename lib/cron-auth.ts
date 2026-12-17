import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

/** Checks the scheduler's `Authorization: Bearer <CRON_SECRET>`. Returns an error response, or null when allowed. */
export function checkCronAuth(req: Request): Response | null {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET is not set" }, { status: 503 });
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  if (got.length !== want.length || !timingSafeEqual(got, want)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return null;
}
