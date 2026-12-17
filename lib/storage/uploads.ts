import mongoose from "mongoose";
import { z } from "zod";
import type { Role } from "@/lib/auth/roles";
import { connectDB } from "@/lib/db/connect";
import { UploadIntent } from "@/lib/db/models";
import { checkRateLimit } from "@/lib/rate-limit";
import { MAX_PDF_BYTES, MAX_VIDEO_BYTES, UPLOAD_URL_TTL_SEC, newKey, storage } from "./index";
import { CONTENT_TYPES, extOf, type FileExt } from "./types";

const CLAIM_WINDOW_MS = 24 * 60 * 60 * 1000;

export const UPLOAD_PURPOSES = ["material", "lecture"] as const;
export type UploadPurpose = (typeof UPLOAD_PURPOSES)[number];

/** Does the file start the way this type of file must? PDF: "%PDF-"; MP4: "ftyp" at byte 4; WebM: the EBML header. */
function looksLike(ext: FileExt, start: Uint8Array): boolean {
  const b = Buffer.from(start);
  if (ext === "pdf") return b.subarray(0, 5).toString("latin1") === "%PDF-";
  if (ext === "mp4") return b.subarray(4, 8).toString("latin1") === "ftyp";
  return b.length >= 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3;
}

const RULES: Record<UploadPurpose, { exts: FileExt[]; max: number; wrongType: string; tooBig: string; invalid: string }> = {
  material: { exts: ["pdf"], max: MAX_PDF_BYTES, wrongType: "Only PDF files can be uploaded.", tooBig: "PDFs must be 50 MB or smaller.", invalid: "This file is not a valid PDF." },
  lecture: {
    exts: ["mp4", "webm"], max: MAX_VIDEO_BYTES,
    wrongType: "Only MP4 or WebM videos can be uploaded. Save or convert the recording as MP4.",
    tooBig: "Videos must be 2 GB or smaller. Record at 720p, or split long lectures into parts.",
    invalid: "This file is not a valid MP4 or WebM video.",
  },
};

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
  const rule = RULES[purpose];
  const ext = rule.exts.find((e) => CONTENT_TYPES[e] === contentType && fileName.toLowerCase().endsWith(`.${e}`));
  if (!ext) throw new UploadError(rule.wrongType);
  if (size > rule.max) throw new UploadError(rule.tooBig);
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
 * the object must exist with the declared size, and it must really be a PDF. A bad file is deleted.
 */
export async function claimUpload(userId: string, key: string, purpose: UploadPurpose = "material"): Promise<{ key: string; size: number; fileName: string }> {
  await connectDB();
  const intent = await UploadIntent.findOne({
    key, user: userId, claimedAt: null, expiresAt: { $gt: new Date() },
    // Intents made before purposes existed are materials.
    ...(purpose === "material" ? { purpose: { $in: ["material", null] } } : { purpose }),
  }).lean();
  if (!intent) throw new UploadError("This upload has expired or was not found. Choose the file again.");
  const rule = RULES[purpose];
  const store = storage();
  const head = await store.head(key);
  if (!head) throw new UploadError("The file didn't finish uploading. Choose the file again.");
  if (head.size !== intent.size || head.size > rule.max) {
    await store.remove(key);
    throw new UploadError("The uploaded file doesn't match the one chosen. Choose the file again.");
  }
  const start = await store.readStart(key, 8);
  if (!start || !looksLike(extOf(key), start)) {
    await store.remove(key);
    throw new UploadError(rule.invalid);
  }
  const claimed = await UploadIntent.findOneAndUpdate({ _id: intent._id, claimedAt: null }, { $set: { claimedAt: new Date() } });
  if (!claimed) throw new UploadError("This upload was already used. Choose the file again.");
  return { key, size: head.size, fileName: intent.fileName };
}
