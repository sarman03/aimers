import mongoose from "mongoose";
import { z } from "zod";
import type { Role } from "@/lib/auth/roles";
import { connectDB } from "@/lib/db/connect";
import { UploadIntent } from "@/lib/db/models";
import { checkRateLimit } from "@/lib/rate-limit";
import { MAX_PDF_BYTES, UPLOAD_URL_TTL_SEC, newKey, storage } from "./index";

const CLAIM_WINDOW_MS = 24 * 60 * 60 * 1000;
const PDF_MAGIC = "%PDF-";

export class UploadError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

const requestSchema = z.object({
  fileName: z.string().trim().min(1).max(200),
  size: z.number().int().positive(),
  contentType: z.string().max(100),
});

/** Step 1 of an upload: checks the file's name, type and size and returns a short-lived URL to PUT it to. */
export async function createUploadIntent(user: { id: string; role: Role }, input: unknown): Promise<{ key: string; url: string }> {
  if (user.role !== "admin" && user.role !== "teacher") throw new UploadError("Only staff can upload files.", 403);
  const parsed = requestSchema.safeParse(input);
  if (!parsed.success) throw new UploadError("Choose a file to upload.");
  const { fileName, size, contentType } = parsed.data;
  if (contentType !== "application/pdf" || !/\.pdf$/i.test(fileName)) throw new UploadError("Only PDF files can be uploaded.");
  if (size > MAX_PDF_BYTES) throw new UploadError("PDFs must be 50 MB or smaller.");
  if (!(await checkRateLimit(`upload:${user.id}`, 60, 3600))) throw new UploadError("Too many uploads in the last hour. Try again later.", 429);

  await connectDB();
  const key = newKey("materials");
  await UploadIntent.create({ key, user: new mongoose.Types.ObjectId(user.id), fileName, size, expiresAt: new Date(Date.now() + CLAIM_WINDOW_MS) });
  const url = await storage().presignPut(key, { contentType, size, ttlSec: UPLOAD_URL_TTL_SEC });
  return { key, url };
}

/**
 * Step 2, when the record using the file is saved: the key must have been issued to this user and not used before,
 * the object must exist with the declared size, and it must really be a PDF. A bad file is deleted.
 */
export async function claimUpload(userId: string, key: string): Promise<{ key: string; size: number; fileName: string }> {
  await connectDB();
  const intent = await UploadIntent.findOne({ key, user: userId, claimedAt: null, expiresAt: { $gt: new Date() } }).lean();
  if (!intent) throw new UploadError("This upload has expired or was not found. Choose the file again.");
  const store = storage();
  const head = await store.head(key);
  if (!head) throw new UploadError("The file didn't finish uploading. Choose the file again.");
  if (head.size !== intent.size || head.size > MAX_PDF_BYTES) {
    await store.remove(key);
    throw new UploadError("The uploaded file doesn't match the one chosen. Choose the file again.");
  }
  const start = await store.readStart(key, PDF_MAGIC.length);
  if (!start || Buffer.from(start).toString("latin1") !== PDF_MAGIC) {
    await store.remove(key);
    throw new UploadError("This file is not a valid PDF.");
  }
  const claimed = await UploadIntent.findOneAndUpdate({ _id: intent._id, claimedAt: null }, { $set: { claimedAt: new Date() } });
  if (!claimed) throw new UploadError("This upload was already used. Choose the file again.");
  return { key, size: head.size, fileName: intent.fileName };
}
