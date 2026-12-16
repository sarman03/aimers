import { createHmac, timingSafeEqual } from "node:crypto";
import { mkdir, open, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import { assertKey, type StorageDriver } from "./types";

/**
 * Development stand-in for R2: files live on disk and the "presigned" URLs point at /api/storage/local, carrying an
 * HMAC signature and an expiry so the app behaves exactly as it will with R2 (nothing is served without a fresh link).
 */
export const LOCAL_ROUTE = "/api/storage/local";

export function localRoot(): string {
  return process.env.LOCAL_STORAGE_DIR || path.join(/* turbopackIgnore: true */ process.cwd(), ".data", "storage");
}

function secret(): string {
  return `local-storage:${process.env.BETTER_AUTH_SECRET || "aimers-dev-only-secret"}`;
}

export type LocalClaim = { method: "PUT" | "GET"; key: string; exp: number; extra: string };

export function signLocal(c: LocalClaim): string {
  return createHmac("sha256", secret()).update(`${c.method}\n${c.key}\n${c.exp}\n${c.extra}`).digest("base64url");
}

/** Checks a signed local URL's parameters. `now` is in milliseconds. */
export function verifyLocal(c: LocalClaim, sig: string, now = Date.now()): boolean {
  if (!Number.isFinite(c.exp) || c.exp * 1000 < now) return false;
  const want = Buffer.from(signLocal(c));
  const got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got);
}

export function localPath(key: string): string {
  assertKey(key);
  // Runtime-only path (development store); keep Turbopack from tracing the whole project into the server bundle.
  return path.join(/* turbopackIgnore: true */ localRoot(), ...key.split("/"));
}

/** Writes a stream to disk, refusing more than maxBytes. Returns the number of bytes written. */
export async function writeLocal(key: string, body: ReadableStream<Uint8Array>, maxBytes: number): Promise<number> {
  const file = localPath(key);
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.part`;
  const fh = await open(tmp, "w");
  let total = 0;
  try {
    const reader = body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new RangeError("too large");
      }
      await fh.write(value);
    }
  } catch (err) {
    await fh.close();
    await rm(tmp, { force: true });
    throw err;
  }
  await fh.close();
  await rename(tmp, file);
  return total;
}

function signedUrl(c: LocalClaim, params: Record<string, string>): string {
  const q = new URLSearchParams({ key: c.key, exp: String(c.exp), ...params, sig: signLocal(c) });
  return `${LOCAL_ROUTE}?${q}`;
}

export function localDriver(): StorageDriver {
  const exp = (ttlSec: number) => Math.floor(Date.now() / 1000) + ttlSec;
  return {
    name: "local",
    async presignPut(key, { size, ttlSec }) {
      assertKey(key);
      const c: LocalClaim = { method: "PUT", key, exp: exp(ttlSec), extra: String(size) };
      return signedUrl(c, { size: String(size) });
    },
    async presignGet(key, { fileName, ttlSec }) {
      assertKey(key);
      const c: LocalClaim = { method: "GET", key, exp: exp(ttlSec), extra: fileName };
      return signedUrl(c, { name: fileName });
    },
    async head(key) {
      try {
        return { size: (await stat(localPath(key))).size };
      } catch {
        return null;
      }
    },
    async readStart(key, n) {
      try {
        const fh = await open(localPath(key), "r");
        try {
          const buf = Buffer.alloc(n);
          const { bytesRead } = await fh.read(buf, 0, n, 0);
          return new Uint8Array(buf.subarray(0, bytesRead));
        } finally {
          await fh.close();
        }
      } catch {
        return null;
      }
    },
    async remove(key) {
      await rm(localPath(key), { force: true });
    },
  };
}
