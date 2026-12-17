import { AwsClient } from "aws4fetch";
import { CONTENT_TYPES, assertKey, contentDisposition, extOf, type StorageDriver } from "./types";

export type R2Config = { accountId: string; accessKeyId: string; secretAccessKey: string; bucket: string };

/** Cloudflare R2 through its S3-compatible API. Presigned URLs carry a SigV4 signature in the query string. */
export function r2Driver(cfg: R2Config): StorageDriver {
  const client = new AwsClient({ accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey, service: "s3", region: "auto" });
  const objectUrl = (key: string) => {
    assertKey(key);
    return new URL(`https://${cfg.accountId}.r2.cloudflarestorage.com/${encodeURIComponent(cfg.bucket)}/${key}`);
  };
  const presign = async (url: URL, method: string, ttlSec: number) => {
    url.searchParams.set("X-Amz-Expires", String(ttlSec));
    const signed = await client.sign(new Request(url, { method }), { aws: { signQuery: true } });
    return signed.url;
  };
  return {
    name: "r2",
    presignPut: async (key, { ttlSec }) => presign(objectUrl(key), "PUT", ttlSec),
    presignGet: async (key, { fileName, ttlSec }) => {
      const url = objectUrl(key);
      const ext = extOf(key);
      url.searchParams.set("response-content-disposition", contentDisposition(fileName, ext));
      url.searchParams.set("response-content-type", CONTENT_TYPES[ext]);
      return presign(url, "GET", ttlSec);
    },
    async head(key) {
      const res = await client.fetch(objectUrl(key), { method: "HEAD" });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`R2 HEAD failed: ${res.status}`);
      return { size: Number(res.headers.get("content-length") ?? 0) };
    },
    async readStart(key, n) {
      const res = await client.fetch(objectUrl(key), { headers: { range: `bytes=0-${n - 1}` } });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`R2 GET failed: ${res.status}`);
      return new Uint8Array(await res.arrayBuffer()).slice(0, n);
    },
    async remove(key) {
      const res = await client.fetch(objectUrl(key), { method: "DELETE" });
      if (!res.ok && res.status !== 404) throw new Error(`R2 DELETE failed: ${res.status}`);
    },
  };
}
