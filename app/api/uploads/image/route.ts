import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { ImageError, MAX_UPLOAD_BYTES, saveImage } from "@/lib/media/images";
import { checkRateLimit } from "@/lib/rate-limit";
import { IMAGES_ALLOWED } from "@/lib/storage/formats";

/** Question images, uploaded one at a time as staff pick them. Stored with an unguessable URL (see saveImage). */
export async function POST(req: Request): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Your session has ended. Log in again." }, { status: 401 });
  if (user.role !== "admin" && user.role !== "teacher") return NextResponse.json({ error: "Only staff can upload images." }, { status: 403 });
  if (Number(req.headers.get("content-length") ?? 0) > MAX_UPLOAD_BYTES + 64 * 1024) return NextResponse.json({ error: `This image is too big. ${IMAGES_ALLOWED}` }, { status: 413 });
  if (!(await checkRateLimit(`image-upload:${user.id}`, 200, 3600))) return NextResponse.json({ error: "Too many uploads in the last hour. Try again later." }, { status: 429 });
  let file: FormDataEntryValue | null;
  try {
    file = (await req.formData()).get("file");
  } catch {
    return NextResponse.json({ error: "Choose an image to upload." }, { status: 400 });
  }
  if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: "Choose an image to upload." }, { status: 400 });
  try {
    const url = await saveImage(file, { maxEdge: 1600, actorId: user.id, private: true });
    return NextResponse.json({ url }, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    if (err instanceof ImageError) return NextResponse.json({ error: err.message }, { status: 400 });
    throw err;
  }
}
