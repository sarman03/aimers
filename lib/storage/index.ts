import { randomBytes } from "node:crypto";
import { localDriver } from "./local";
import { r2Driver } from "./r2";
import type { StorageDriver } from "./types";

import type { FileExt } from "./types";

export { MAX_MATERIAL_BYTES, MAX_VIDEO_BYTES } from "./formats";
export { safeFileName, type FileExt, type StorageDriver } from "./types";

/** Video links must outlast a viewing session (the player fetches a new one if it expires mid-lecture). */
export const VIDEO_URL_TTL_SEC = 4 * 60 * 60;
export const UPLOAD_URL_TTL_SEC = 15 * 60;
export const DOWNLOAD_URL_TTL_SEC = 5 * 60;
/** The viewer fetches the file as soon as it has the link, so the link needn't outlive that. */
export const VIEW_URL_TTL_SEC = 60;

/** R2 when its four variables are set; the local disk store in development and tests; production without R2 is an error. */
export function storageMode(): "r2" | "local" {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET } = process.env;
  if (R2_ACCOUNT_ID && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY && R2_BUCKET) return "r2";
  if (process.env.NODE_ENV === "production") {
    throw new Error("R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET must be set in production.");
  }
  return "local";
}

export function storage(): StorageDriver {
  if (storageMode() === "r2") {
    return r2Driver({
      accountId: process.env.R2_ACCOUNT_ID!,
      accessKeyId: process.env.R2_ACCESS_KEY_ID!,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
      bucket: process.env.R2_BUCKET!,
    });
  }
  return localDriver();
}

/** A fresh, unguessable key such as "materials/2027/Xk3…(24 chars).pdf". */
export function newKey(prefix: "materials" | "lectures", now = new Date(), ext: FileExt = "pdf"): string {
  return `${prefix}/${now.getUTCFullYear()}/${randomBytes(18).toString("base64url")}.${ext}`;
}
