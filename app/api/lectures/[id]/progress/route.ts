import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { canWatch, saveProgress } from "@/lib/lectures/access";

const body = z.object({
  positionSec: z.number().finite().min(0).max(24 * 3600),
  durationSec: z.number().finite().min(0).max(24 * 3600).nullable().optional(),
  ended: z.boolean().optional(),
});

/** Saves a student's place in a lecture. Sent by the player about once a minute, on pause, at the end and on leaving. */
export async function POST(req: Request, ctx: RouteContext<"/api/lectures/[id]/progress">): Promise<Response> {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  if (!user) return new Response(null, { status: 401 });
  // Staff previews aren't tracked.
  if (user.role !== "student") return new Response(null, { status: 204 });
  let parsed;
  try {
    // sendBeacon posts text/plain, so read the body as text.
    parsed = body.safeParse(JSON.parse(await req.text()));
  } catch {
    return new Response(null, { status: 400 });
  }
  if (!parsed.success) return new Response(null, { status: 400 });
  const d = await canWatch(user, id);
  if (!d.ok) return new Response(null, { status: d.reason === "forbidden" ? 403 : 404 });
  await saveProgress(user.id, id, { positionSec: parsed.data.positionSec, durationSec: parsed.data.durationSec ?? null, ended: parsed.data.ended });
  return new Response(null, { status: 204 });
}
