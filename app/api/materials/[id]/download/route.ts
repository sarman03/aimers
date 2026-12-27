import { NextResponse } from "next/server";
import { dashboardPathFor } from "@/lib/auth/roles";
import { getCurrentUser } from "@/lib/auth/session";
import { connectDB } from "@/lib/db/connect";
import { Material } from "@/lib/db/models";
import { canOpen } from "@/lib/materials/access";
import { DOWNLOAD_URL_TTL_SEC, storage } from "@/lib/storage";

/** Staff only: checks access, then redirects to a 5-minute signed link. Students read materials in the on-site viewer instead. */
export async function GET(req: Request, ctx: RouteContext<"/api/materials/[id]/download">): Promise<Response> {
  const { id } = await ctx.params;
  const origin = new URL(req.url).origin;
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent("/student/materials")}`, origin), 303);
  if (user.role === "student") return NextResponse.redirect(new URL(`/student/materials/${encodeURIComponent(id)}`, origin), 303);
  const d = await canOpen(user, id);
  if (!d.ok) return NextResponse.redirect(new URL(`${dashboardPathFor(user.role)}/materials?notice=${d.reason}`, origin), 303);
  const url = await storage().presignGet(d.fileKey, { fileName: d.fileName, ttlSec: DOWNLOAD_URL_TTL_SEC });
  await connectDB();
  await Material.updateOne({ _id: id }, { $inc: { downloads: 1 } });
  console.info(`[materials] download user=${user.id} role=${user.role} material=${id}`);
  return NextResponse.redirect(new URL(url, origin), { status: 302, headers: { "cache-control": "no-store", "referrer-policy": "no-referrer" } });
}
