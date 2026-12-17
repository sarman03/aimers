import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { AwsClient } from "aws4fetch";
import { localRoot } from "@/lib/storage/local";

/** Where backup files live: keys such as "backups/2026-12-17/users.json.gz". */
export interface BackupStore {
  readonly name: "r2" | "local";
  put(key: string, body: Uint8Array): Promise<void>;
  get(key: string): Promise<Uint8Array | null>;
  /** Keys under a prefix (one level is enough here: "backups/" lists every file of every day). */
  list(prefix: string): Promise<string[]>;
  remove(key: string): Promise<void>;
}

const KEY_RE = /^backups\/\d{4}-\d{2}-\d{2}\/[a-z_]+\.json\.gz$/;
function assertBackupKey(key: string) {
  if (!KEY_RE.test(key)) throw new Error(`Invalid backup key: ${key}`);
}

function r2Store(): BackupStore {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET } = process.env;
  const client = new AwsClient({ accessKeyId: R2_ACCESS_KEY_ID!, secretAccessKey: R2_SECRET_ACCESS_KEY!, service: "s3", region: "auto" });
  const bucketUrl = `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${encodeURIComponent(R2_BUCKET!)}`;
  const url = (key: string) => {
    assertBackupKey(key);
    return `${bucketUrl}/${key}`;
  };
  return {
    name: "r2",
    async put(key, body) {
      const res = await client.fetch(url(key), { method: "PUT", body: body as Uint8Array<ArrayBuffer>, headers: { "content-type": "application/gzip" } });
      if (!res.ok) throw new Error(`R2 PUT ${key} failed: ${res.status}`);
    },
    async get(key) {
      const res = await client.fetch(url(key));
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`R2 GET ${key} failed: ${res.status}`);
      return new Uint8Array(await res.arrayBuffer());
    },
    async list(prefix) {
      const keys: string[] = [];
      let token: string | null = null;
      do {
        const q = new URLSearchParams({ "list-type": "2", prefix, "max-keys": "1000" });
        if (token) q.set("continuation-token", token);
        const res = await client.fetch(`${bucketUrl}?${q}`);
        if (!res.ok) throw new Error(`R2 LIST ${prefix} failed: ${res.status}`);
        const xml = await res.text();
        for (const m of xml.matchAll(/<Key>([^<]+)<\/Key>/g)) keys.push(m[1]);
        token = /<IsTruncated>true<\/IsTruncated>/.test(xml) ? (xml.match(/<NextContinuationToken>([^<]+)<\/NextContinuationToken>/)?.[1] ?? null) : null;
      } while (token);
      return keys;
    },
    async remove(key) {
      const res = await client.fetch(url(key), { method: "DELETE" });
      if (!res.ok && res.status !== 404) throw new Error(`R2 DELETE ${key} failed: ${res.status}`);
    },
  };
}

function localStore(): BackupStore {
  const file = (key: string) => {
    assertBackupKey(key);
    return path.join(localRoot(), key);
  };
  return {
    name: "local",
    async put(key, body) {
      await mkdir(path.dirname(file(key)), { recursive: true });
      await writeFile(file(key), body);
    },
    async get(key) {
      try {
        return new Uint8Array(await readFile(file(key)));
      } catch (err) {
        if ((err as { code?: string }).code === "ENOENT") return null;
        throw err;
      }
    },
    async list(prefix) {
      const root = path.join(localRoot(), "backups");
      const days = await readdir(root).catch(() => [] as string[]);
      const keys: string[] = [];
      for (const day of days) for (const f of await readdir(path.join(root, day)).catch(() => [] as string[])) keys.push(`backups/${day}/${f}`);
      return keys.filter((k) => k.startsWith(prefix)).sort();
    },
    async remove(key) {
      await rm(file(key), { force: true });
    },
  };
}

/** R2 when configured; the local storage folder outside production; null (backups skipped) in production without R2. */
export function backupStore(): BackupStore | null {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET } = process.env;
  if (R2_ACCOUNT_ID && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY && R2_BUCKET) return r2Store();
  if (process.env.NODE_ENV === "production") return null;
  return localStore();
}
