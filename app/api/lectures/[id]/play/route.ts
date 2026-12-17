import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { canWatch } from "@/lib/lectures/access";
import { VIDEO_URL_TTL_SEC, storage } from "@/lib/storage";

const NO_STORE = { "cache-control": "no-store", "referrer-policy": "no-referrer" };

/**
 * After an access check, returns a signed link to the video that works for a few hours. The player calls this once
 * per viewing (and again if the link expires); the video itself streams straight from storage, not through here.
 */
export async function GET(_req: Request, ctx: RouteContext<"/api/lectures/[id]/play">): Promise<Response> {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Your session has ended. Log in again." }, { status: 401, headers: NO_STORE });
  const d = await canWatch(user, id);
  if (!d.ok) {
    const error = d.reason === "forbidden" ? "This lecture is for a batch you're not enrolled in, or your access has ended." : "This lecture is no longer available.";
    return NextResponse.json({ error }, { status: d.reason === "forbidden" ? 403 : 404, headers: NO_STORE });
  }
  const url = await storage().presignGet(d.videoKey, { fileName: d.title || d.videoName, ttlSec: VIDEO_URL_TTL_SEC });
  console.info(`[lectures] play user=${user.id} role=${user.role} lecture=${id}`);
  return NextResponse.json({ url, expiresInSec: VIDEO_URL_TTL_SEC }, { headers: NO_STORE });
}
