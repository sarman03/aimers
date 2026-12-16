import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { MAX_PDF_BYTES } from "@/lib/storage";
import { UploadError, createUploadIntent } from "@/lib/storage/uploads";

/** Returns a short-lived URL the browser PUTs a PDF to. Staff only; the file never passes through this server. */
export async function POST(req: Request): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Your session has ended. Log in again." }, { status: 401 });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Choose a file to upload." }, { status: 400 });
  }
  try {
    const { key, url } = await createUploadIntent(user, body);
    return NextResponse.json({ key, url, maxBytes: MAX_PDF_BYTES }, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    if (err instanceof UploadError) return NextResponse.json({ error: err.message }, { status: err.status });
    throw err;
  }
}
