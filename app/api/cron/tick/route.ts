import { NextResponse } from "next/server";
import { checkCronAuth } from "@/lib/cron-auth";
import { runTick } from "@/lib/jobs/tick";

/** Called every 5 minutes by the scheduled function (netlify/functions/scheduler.mts) with the shared secret. */
export async function POST(req: Request): Promise<Response> {
  const denied = checkCronAuth(req);
  if (denied) return denied;
  const result = await runTick();
  const { finalised, emails, daily } = result;
  if (finalised || emails?.sent || emails?.failed || result.errors.length) {
    console.info(`[scheduler] finalised=${finalised} emails=${JSON.stringify(emails)} daily=${JSON.stringify(daily)} errors=${result.errors.join(",") || "none"}`);
  }
  return NextResponse.json(result, { status: result.errors.length ? 500 : 200 });
}
