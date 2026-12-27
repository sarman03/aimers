import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { connectDB } from "@/lib/db/connect";
import { Material } from "@/lib/db/models";
import { canOpen } from "@/lib/materials/access";
import { VIEW_URL_TTL_SEC, storage } from "@/lib/storage";
import { viewKind } from "@/lib/storage/formats";

const NO_STORE = { "cache-control": "no-store", "referrer-policy": "no-referrer" };
const refuse = (error: string, status: number) => NextResponse.json({ error }, { status, headers: NO_STORE });

/** After an access check, returns a one-minute link that the on-site viewer fetches the file from, and counts the opening. */
export async function GET(_req: Request, ctx: RouteContext<"/api/materials/[id]/view">): Promise<Response> {
  const { id } = await ctx.params;
  const user = await getCurrentUser();
  if (!user) return refuse("Your session has ended. Log in again.", 401);
  const d = await canOpen(user, id);
  if (!d.ok) return d.reason === "forbidden" ? refuse("This material is for a batch you're not enrolled in, or your access has ended.", 403) : refuse("This material is no longer available.", 404);
  const kind = viewKind(d.fileName);
  if (!kind) return refuse("This type of file can't be shown on the website.", 415);
  const url = await storage().presignGet(d.fileKey, { fileName: d.fileName, ttlSec: VIEW_URL_TTL_SEC });
  await connectDB();
  await Material.updateOne({ _id: id }, { $inc: { downloads: 1 } });
  console.info(`[materials] view user=${user.id} role=${user.role} material=${id}`);
  return NextResponse.json({ url, kind }, { headers: NO_STORE });
}
