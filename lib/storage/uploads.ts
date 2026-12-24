import mongoose from "mongoose";
import { z } from "zod";
import type { Role } from "@/lib/auth/roles";
import { connectDB } from "@/lib/db/connect";
import { UploadIntent } from "@/lib/db/models";
import { checkRateLimit } from "@/lib/rate-limit";
import { CONTENT_TYPES, UPLOAD_PURPOSES, UPLOAD_RULES, invalidFileMessage, tooBigMessage, uploadExt, wrongTypeMessage, type FileExt, type UploadPurpose } from "./formats";
import { UPLOAD_URL_TTL_SEC, newKey, storage } from "./index";
import { extOf } from "./types";

const CLAIM_WINDOW_MS = 24 * 60 * 60 * 1000;

const ascii = (b: Buffer, from: number, to: number) => b.subarray(from, to).toString("latin1");
const startsWith = (b: Buffer, ...bytes: number[]) => b.length >= bytes.length && bytes.every((x, i) => b[i] === x);
/** Enough of the file to recognise it (a WebM or MKV names itself within its first few dozen bytes). */
const SNIFF_BYTES = 512;

/** Does the file start the way this type of file must? The name alone proves nothing: files get renamed. */
function looksLike(ext: FileExt, start: Uint8Array): boolean {
  const b = Buffer.from(start);
  switch (ext) {
    case "pdf": return ascii(b, 0, 5) === "%PDF-";
    case "docx": case "pptx": case "xlsx": case "zip": return startsWith(b, 0x50, 0x4b, 0x03, 0x04);
    case "doc": case "ppt": case "xls": return startsWith(b, 0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1);
    case "jpg": return startsWith(b, 0xff, 0xd8, 0xff);
    case "png": return startsWith(b, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
    case "webp": return ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 12) === "WEBP";
    // Text has no zero bytes, unless it is UTF-16, which starts with a byte order mark.
    case "txt": return startsWith(b, 0xff, 0xfe) || startsWith(b, 0xfe, 0xff) || !b.includes(0);
    case "mp4": return ascii(b, 4, 8) === "ftyp";
    // Older QuickTime files have no "ftyp" and start straight with one of these.
    case "mov": return ["ftyp", "moov", "mdat", "wide", "free", "skip"].includes(ascii(b, 4, 8));
    // MKV has the same first bytes as WebM.
    case "webm": return startsWith(b, 0x1a, 0x45, 0xdf, 0xa3) && !b.includes("matroska");
  }
}

export class UploadError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

const requestSchema = z.object({
  fileName: z.string().trim().min(1).max(200),
  size: z.number().int().positive(),
  contentType: z.string().max(100),
  purpose: z.enum(UPLOAD_PURPOSES).default("material"),
});

/** Step 1 of an upload: checks the file's name, type and size and returns a short-lived URL to PUT it to. */
export async function createUploadIntent(user: { id: string; role: Role }, input: unknown): Promise<{ key: string; url: string; maxBytes: number }> {
  if (user.role !== "admin" && user.role !== "teacher") throw new UploadError("Only staff can upload files.", 403);
  const parsed = requestSchema.safeParse(input);
  if (!parsed.success) throw new UploadError("Choose a file to upload.");
  const { fileName, size, contentType, purpose } = parsed.data;
  const rule = UPLOAD_RULES[purpose];
  const ext = uploadExt(purpose, fileName);
  if (!ext || CONTENT_TYPES[ext] !== contentType) throw new UploadError(wrongTypeMessage(purpose, fileName));
  if (size > rule.max) throw new UploadError(tooBigMessage(purpose));
  if (!(await checkRateLimit(`upload:${user.id}`, 60, 3600))) throw new UploadError("Too many uploads in the last hour. Try again later.", 429);

  await connectDB();
  const key = newKey(purpose === "lecture" ? "lectures" : "materials", new Date(), ext);
  await UploadIntent.create({ key, user: new mongoose.Types.ObjectId(user.id), fileName, size, purpose, expiresAt: new Date(Date.now() + CLAIM_WINDOW_MS) });
  // Videos can take a while on a slow connection: give the PUT longer to start.
  const ttlSec = purpose === "lecture" ? 4 * UPLOAD_URL_TTL_SEC : UPLOAD_URL_TTL_SEC;
  const url = await storage().presignPut(key, { contentType, size, ttlSec });
  return { key, url, maxBytes: rule.max };
}

/**
 * Step 2, when the record using the file is saved: the key must have been issued to this user and not used before,
 * the object must exist with the declared size, and its contents must match its type. A bad file is deleted.
 */
export async function claimUpload(userId: string, key: string, purpose: UploadPurpose = "material"): Promise<{ key: string; size: number; fileName: string }> {
  await connectDB();
  const intent = await UploadIntent.findOne({
    key, user: userId, claimedAt: null, expiresAt: { $gt: new Date() },
    // Intents made before purposes existed are materials.
    ...(purpose === "material" ? { purpose: { $in: ["material", null] } } : { purpose }),
  }).lean();
  if (!intent) throw new UploadError("This upload has expired or was not found. Choose the file again.");
  const rule = UPLOAD_RULES[purpose];
  const store = storage();
  const head = await store.head(key);
  if (!head) throw new UploadError("The file didn't finish uploading. Choose the file again.");
  if (head.size !== intent.size || head.size > rule.max) {
    await store.remove(key);
    throw new UploadError("The uploaded file doesn't match the one chosen. Choose the file again.");
  }
  const start = await store.readStart(key, SNIFF_BYTES);
  if (!start || !looksLike(extOf(key), start)) {
    await store.remove(key);
    throw new UploadError(invalidFileMessage(purpose));
  }
  const claimed = await UploadIntent.findOneAndUpdate({ _id: intent._id, claimedAt: null }, { $set: { claimedAt: new Date() } });
  if (!claimed) throw new UploadError("This upload was already used. Choose the file again.");
  return { key, size: head.size, fileName: intent.fileName };
}
