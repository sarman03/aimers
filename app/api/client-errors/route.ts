import { NextResponse } from "next/server";
import { z } from "zod";
import { reportError } from "@/lib/monitoring/report";
import { checkRateLimit } from "@/lib/rate-limit";

const MAX_BYTES = 4096;
const schema = z.object({
  message: z.string().max(500),
  type: z.string().max(100).optional(),
  stack: z.string().max(2500).optional(),
  url: z.string().max(300).optional(),
  digest: z.string().max(100).optional(),
  kind: z.string().max(40).optional(),
});

function sameOrigin(req: Request): boolean {
  if (req.headers.get("sec-fetch-site") === "same-origin") return true;
  const origin = req.headers.get("origin");
  return !!origin && new URL(origin).host === req.headers.get("host");
}

/** Browser error reports from instrumentation-client.ts and the error pages. Same-origin, small, and rate limited. */
export async function POST(req: Request): Promise<Response> {
  if (!sameOrigin(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const text = await req.text();
  if (text.length > MAX_BYTES) return NextResponse.json({ error: "Too large" }, { status: 413 });
  const ip = req.headers.get("x-nf-client-connection-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  if (!(await checkRateLimit(`client-error:${ip}`, 30, 3600))) return new NextResponse(null, { status: 429 });
  let parsed;
  try {
    parsed = schema.safeParse(JSON.parse(text));
  } catch {
    return NextResponse.json({ error: "Invalid" }, { status: 400 });
  }
  if (!parsed.success) return NextResponse.json({ error: "Invalid" }, { status: 400 });
  const d = parsed.data;
  const err = Object.assign(new Error(d.message), { name: d.type || "Error", stack: d.stack });
  await reportError(err, {
    source: "browser",
    tags: { digest: d.digest, kind: d.kind, userAgent: req.headers.get("user-agent")?.slice(0, 200) ?? undefined },
    request: { url: d.url },
  });
  return new NextResponse(null, { status: 204 });
}
