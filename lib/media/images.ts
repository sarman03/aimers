import { randomBytes } from "node:crypto";
import mongoose from "mongoose";
import sharp from "sharp";
import { connectDB } from "@/lib/db/connect";
import { MediaImage } from "@/lib/db/models";
import { IMAGES_ALLOWED, MAX_IMAGE_BYTES } from "@/lib/storage/formats";

export const MAX_UPLOAD_BYTES = MAX_IMAGE_BYTES;
const ACCEPTED = new Set(["jpeg", "png", "webp"]);
const URL_RE = /^\/media\/([a-f0-9]{24})(?:-[a-f0-9]{24})?$/;
const PARAM_RE = /^([a-f0-9]{24})(?:-([a-f0-9]{24}))?$/;

export class ImageError extends Error {}

/** Decodes any JPG/PNG/WebP (the bytes decide, not the file name), fixes rotation, strips metadata, fits within maxEdge, encodes WebP. */
export async function processImage(input: Buffer, maxEdge: number): Promise<{ data: Buffer; width: number; height: number }> {
  try {
    const img = sharp(input, { limitInputPixels: 40_000_000, failOn: "error" });
    const meta = await img.metadata();
    if (!meta.format || !ACCEPTED.has(meta.format)) throw new ImageError("unsupported");
    const { data, info } = await img
      .rotate()
      .resize({ width: maxEdge, height: maxEdge, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer({ resolveWithObject: true });
    return { data, width: info.width, height: info.height };
  } catch {
    throw new ImageError(`This file is damaged, or isn't a supported image. ${IMAGES_ALLOWED}`);
  }
}

/** Stores the image and returns its URL. With `private`, the URL carries a random token and the bare id is refused. */
export async function saveImage(file: File, opts: { maxEdge: number; actorId: string | null; private?: boolean }): Promise<string> {
  if (file.size > MAX_UPLOAD_BYTES) throw new ImageError(`This image is too big. ${IMAGES_ALLOWED}`);
  const out = await processImage(Buffer.from(await file.arrayBuffer()), opts.maxEdge);
  await connectDB();
  const doc = await MediaImage.create({
    data: out.data,
    contentType: "image/webp",
    width: out.width,
    height: out.height,
    bytes: out.data.length,
    uploadedBy: opts.actorId ? new mongoose.Types.ObjectId(opts.actorId) : null,
    token: opts.private ? randomBytes(12).toString("hex") : null,
  });
  return `/media/${doc._id.toString()}${doc.token ? `-${doc.token}` : ""}`;
}

/** `param` is the last URL segment: "<id>" for public images, "<id>-<token>" for private ones. */
export async function readImage(param: string): Promise<{ data: Buffer; contentType: string } | null> {
  const m = param.match(PARAM_RE);
  if (!m) return null;
  await connectDB();
  const doc = await MediaImage.findById(m[1], { data: 1, contentType: 1, token: 1 }).lean();
  if (!doc || (doc.token ?? null) !== (m[2] ?? null)) return null;
  // .lean() returns MongoDB's Binary wrapper rather than a Node Buffer; its bytes live in .buffer.
  const raw = doc.data as unknown;
  const data = Buffer.isBuffer(raw) ? raw : Buffer.from((raw as { buffer: Uint8Array }).buffer);
  return { data, contentType: doc.contentType };
}

export async function deleteImageByUrl(url: string | null | undefined): Promise<void> {
  const id = url?.match(URL_RE)?.[1];
  if (!id) return;
  await connectDB();
  await MediaImage.deleteOne({ _id: id });
}

/**
 * Reads an <ImageField> submission. The caller saves `url` on its record; on success it deletes `replaced`,
 * and on failure it deletes `uploaded` so no orphan is left behind.
 */
export async function imageFromForm(
  fd: FormData,
  name: string,
  current: string | null,
  opts: { maxEdge: number; actorId: string; private?: boolean },
): Promise<{ url: string | null; uploaded: string | null; replaced: string | null }> {
  const file = fd.get(name);
  if (file instanceof File && file.size > 0) {
    if (file.size > MAX_UPLOAD_BYTES) throw new ImageError(`This image is too big. ${IMAGES_ALLOWED}`);
    const uploaded = await saveImage(file, opts);
    return { url: uploaded, uploaded, replaced: current };
  }
  if (fd.get(`${name}Remove`) === "on") return { url: null, uploaded: null, replaced: current };
  return { url: current, uploaded: null, replaced: null };
}
