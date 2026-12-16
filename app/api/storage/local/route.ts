import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { MAX_PDF_BYTES, storageMode } from "@/lib/storage";
import { localPath, verifyLocal, writeLocal } from "@/lib/storage/local";
import { KEY_RE, contentDisposition } from "@/lib/storage/types";

/** The development stand-in for R2's presigned URLs. Off (404) whenever R2 is configured. */
function params(req: Request) {
  const q = new URL(req.url).searchParams;
  const key = q.get("key") ?? "";
  return { key, exp: Number(q.get("exp")), sig: q.get("sig") ?? "", size: q.get("size") ?? "", name: q.get("name") ?? "" };
}

const text = (body: string, status: number) => new Response(body, { status, headers: { "content-type": "text/plain", "cache-control": "no-store" } });

export async function PUT(req: Request): Promise<Response> {
  if (storageMode() !== "local") return text("Not found", 404);
  const p = params(req);
  if (!KEY_RE.test(p.key) || !verifyLocal({ method: "PUT", key: p.key, exp: p.exp, extra: p.size }, p.sig)) return text("This upload link is invalid or has expired.", 403);
  const size = Number(p.size);
  const declared = Number(req.headers.get("content-length") ?? size);
  if (!Number.isInteger(size) || size <= 0 || size > MAX_PDF_BYTES || declared > size) return text("File too large.", 413);
  if (!req.body) return text("Empty upload.", 400);
  try {
    await writeLocal(p.key, req.body, size);
  } catch (err) {
    if (err instanceof RangeError) return text("File too large.", 413);
    throw err;
  }
  return new Response(null, { status: 200 });
}

export async function GET(req: Request): Promise<Response> {
  if (storageMode() !== "local") return text("Not found", 404);
  const p = params(req);
  if (!KEY_RE.test(p.key) || !verifyLocal({ method: "GET", key: p.key, exp: p.exp, extra: p.name }, p.sig)) return text("This download link is invalid or has expired.", 403);
  const file = localPath(p.key);
  let size: number;
  try {
    size = (await stat(file)).size;
  } catch {
    return text("Not found", 404);
  }
  const body = Readable.toWeb(createReadStream(file)) as ReadableStream<Uint8Array>;
  return new Response(body, {
    headers: {
      "content-type": "application/pdf",
      "content-length": String(size),
      "content-disposition": contentDisposition(p.name),
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
    },
  });
}
