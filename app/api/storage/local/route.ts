import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { MAX_MATERIAL_BYTES, MAX_VIDEO_BYTES, storageMode } from "@/lib/storage";
import { localPath, verifyLocal, writeLocal } from "@/lib/storage/local";
import { KEY_RE, contentDisposition, extOf, isVideo, servedType } from "@/lib/storage/types";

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
  const max = isVideo(extOf(p.key)) ? MAX_VIDEO_BYTES : MAX_MATERIAL_BYTES;
  if (!Number.isInteger(size) || size <= 0 || size > max || declared > size) return text("File too large.", 413);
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
  const ext = extOf(p.key);
  const headers: Record<string, string> = {
    "content-type": servedType(ext),
    "content-disposition": contentDisposition(p.name, ext),
    "accept-ranges": "bytes",
    "cache-control": "private, no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
  };
  // Videos seek with byte ranges, as they do against R2.
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (range && (range[1] || range[2])) {
    let start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    let end = range[1] && range[2] ? Number(range[2]) : size - 1;
    end = Math.min(end, size - 1);
    if (start > end || start >= size) return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
    start = Math.max(0, start);
    const body = Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream<Uint8Array>;
    return new Response(body, { status: 206, headers: { ...headers, "content-length": String(end - start + 1), "content-range": `bytes ${start}-${end}/${size}` } });
  }
  const body = Readable.toWeb(createReadStream(file)) as ReadableStream<Uint8Array>;
  return new Response(body, { headers: { ...headers, "content-length": String(size) } });
}
