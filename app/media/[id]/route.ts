import { connection } from "next/server";
import { readImage } from "@/lib/media/images";

/** Images never change once stored (a new upload gets a new id), so browsers and the CDN may cache them for a year. */
export async function GET(_req: Request, ctx: RouteContext<"/media/[id]">) {
  await connection();
  const { id } = await ctx.params;
  const img = await readImage(id);
  if (!img) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(img.data), {
    headers: {
      "Content-Type": img.contentType,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
