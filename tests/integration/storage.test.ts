import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { GET, PUT } from "@/app/api/storage/local/route";
import { UploadIntent } from "@/lib/db/models";
import { MAX_MATERIAL_BYTES, newKey, storage, storageMode } from "@/lib/storage";
import { r2Driver } from "@/lib/storage/r2";
import { CONTENT_TYPES, type FileExt } from "@/lib/storage/formats";
import { safeFileName } from "@/lib/storage/types";
import { UploadError, claimUpload, createUploadIntent } from "@/lib/storage/uploads";

let dir = "";
beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "aimers-storage-"));
  process.env.LOCAL_STORAGE_DIR = dir;
  await startTestDB();
});
afterAll(async () => {
  await stopTestDB();
  await rm(dir, { recursive: true, force: true });
});
beforeEach(clearTestDB);

const BASE = "http://localhost:3000";
const PDF = new TextEncoder().encode("%PDF-1.4\n% test file\n%%EOF\n");
const admin = { id: new mongoose.Types.ObjectId().toString(), role: "admin" as const };
const teacher = { id: new mongoose.Types.ObjectId().toString(), role: "teacher" as const };

const put = (url: string, body: Uint8Array) =>
  PUT(new Request(new URL(url, BASE), { method: "PUT", body: body as BodyInit, headers: { "content-length": String(body.byteLength) }, duplex: "half" } as RequestInit));

async function upload(user: { id: string; role: "admin" | "teacher" }, body: Uint8Array, declared = body.byteLength, name = "Notes.pdf") {
  const { key, url } = await createUploadIntent(user, { fileName: name, size: declared, contentType: "application/pdf" });
  const res = await put(url, body);
  return { key, url, res };
}

describe("local storage driver", () => {
  it("is the driver outside production when R2 is not configured", () => {
    expect(storageMode()).toBe("local");
    vi.stubEnv("NODE_ENV", "production");
    expect(() => storageMode()).toThrow(/R2_ACCOUNT_ID/);
    vi.unstubAllEnvs();
  });

  it("uploads through a signed PUT and serves through a signed GET", async () => {
    const { key, res } = await upload(admin, PDF);
    expect(res.status).toBe(200);
    const s = storage();
    expect(await s.head(key)).toEqual({ size: PDF.byteLength });
    expect(Buffer.from((await s.readStart(key, 5))!).toString()).toBe("%PDF-");

    const url = await s.presignGet(key, { fileName: "Chapter 1 notes.pdf", ttlSec: 300 });
    const got = await GET(new Request(new URL(url, BASE)));
    expect(got.status).toBe(200);
    expect(got.headers.get("content-type")).toBe("application/pdf");
    expect(got.headers.get("content-disposition")).toBe('inline; filename="Chapter 1 notes.pdf"');
    expect(new Uint8Array(await got.arrayBuffer())).toEqual(PDF);

    await s.remove(key);
    expect(await s.head(key)).toBeNull();
  });

  it("refuses tampered, expired and oversized requests", async () => {
    const { key, url } = await createUploadIntent(admin, { fileName: "a.pdf", size: PDF.byteLength, contentType: "application/pdf" });
    const tampered = url.replace(/size=\d+/, "size=999999");
    expect((await put(tampered, PDF)).status).toBe(403);
    const bigger = new Uint8Array(PDF.byteLength + 10).fill(65);
    expect((await put(url, bigger)).status).toBe(413);
    expect(await storage().head(key)).toBeNull();

    const getUrl = await storage().presignGet(key, { fileName: "a.pdf", ttlSec: 300 });
    expect((await GET(new Request(new URL(getUrl.replace("name=a.pdf", "name=b.pdf"), BASE)))).status).toBe(403);
    const expired = await storage().presignGet(key, { fileName: "a.pdf", ttlSec: -1 });
    expect((await GET(new Request(new URL(expired, BASE)))).status).toBe(403);
    const traversal = getUrl.replace(/key=[^&]+/, "key=" + encodeURIComponent("../../etc/passwd"));
    expect((await GET(new Request(new URL(traversal, BASE)))).status).toBe(403);
  });
});

describe("R2 driver", () => {
  it("presigns query-string SigV4 URLs on the account endpoint", async () => {
    const d = r2Driver({ accountId: "acc123", accessKeyId: "AKID", secretAccessKey: "secret", bucket: "aimers" });
    const key = newKey("materials");
    const put = new URL(await d.presignPut(key, { contentType: "application/pdf", size: 10, ttlSec: 900 }));
    expect(put.host).toBe("acc123.r2.cloudflarestorage.com");
    expect(put.pathname).toBe(`/aimers/${key}`);
    expect(put.searchParams.get("X-Amz-Algorithm")).toBe("AWS4-HMAC-SHA256");
    expect(put.searchParams.get("X-Amz-Expires")).toBe("900");
    expect(put.searchParams.get("X-Amz-Signature")).toMatch(/^[a-f0-9]{64}$/);
    const get = new URL(await d.presignGet(key, { fileName: "Notes.pdf", ttlSec: 300 }));
    expect(get.searchParams.get("response-content-disposition")).toBe('inline; filename="Notes.pdf"');
    expect(get.searchParams.get("X-Amz-Expires")).toBe("300");
    await expect(d.presignPut("../x.pdf", { contentType: "application/pdf", size: 1, ttlSec: 60 })).rejects.toThrow(/Invalid storage key/);
  });
});

describe("upload intents", () => {
  it("accepts staff files of the allowed types, up to 50 MB", async () => {
    const student = { id: new mongoose.Types.ObjectId().toString(), role: "student" as const };
    const ok = { fileName: "x.pdf", size: 1000, contentType: "application/pdf" };
    await expect(createUploadIntent(student, ok)).rejects.toMatchObject({ status: 403 });
    await expect(createUploadIntent(admin, { ...ok, contentType: "image/png" })).rejects.toThrow("Allowed for study material: PDF, Word");
    await expect(createUploadIntent(admin, { ...ok, fileName: "x.exe" })).rejects.toThrow("Allowed for study material: PDF, Word");
    await expect(createUploadIntent(admin, { ...ok, size: MAX_MATERIAL_BYTES + 1 })).rejects.toThrow("50 MB");
    await expect(createUploadIntent(admin, { ...ok, size: 0 })).rejects.toBeInstanceOf(UploadError);
    const r = await createUploadIntent(teacher, ok);
    expect(r.key).toMatch(/^materials\/\d{4}\/[A-Za-z0-9_-]{24}\.pdf$/);
    expect(await UploadIntent.countDocuments({ key: r.key, user: teacher.id })).toBe(1);
  });

  it("claims only a finished upload of a real PDF, by its owner, once", async () => {
    const { key } = await upload(admin, PDF, PDF.byteLength, "Chapter.pdf");
    await expect(claimUpload(teacher.id, key)).rejects.toThrow("expired or was not found");
    expect(await claimUpload(admin.id, key)).toEqual({ key, size: PDF.byteLength, fileName: "Chapter.pdf" });
    await expect(claimUpload(admin.id, key)).rejects.toThrow("expired or was not found");

    const pending = await createUploadIntent(admin, { fileName: "p.pdf", size: 10, contentType: "application/pdf" });
    await expect(claimUpload(admin.id, pending.key)).rejects.toThrow("didn't finish uploading");

    const fake = await upload(admin, new TextEncoder().encode("MZ not a pdf at all"));
    await expect(claimUpload(admin.id, fake.key)).rejects.toThrow("renamed from another type. Allowed for study material");
    expect(await storage().head(fake.key)).toBeNull();
  });

  const bytes = (...b: number[]) => new Uint8Array([...b, ...new Array(40).fill(65)]);
  const ZIP = bytes(0x50, 0x4b, 3, 4);
  const OLE = bytes(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1);
  const samples: [string, FileExt, Uint8Array, "inline" | "attachment"][] = [
    ["a.docx", "docx", ZIP, "attachment"], ["a.pptx", "pptx", ZIP, "attachment"], ["a.xlsx", "xlsx", ZIP, "attachment"], ["a.zip", "zip", ZIP, "attachment"],
    ["a.doc", "doc", OLE, "attachment"], ["a.ppt", "ppt", OLE, "attachment"], ["a.xls", "xls", OLE, "attachment"],
    ["a.JPEG", "jpg", bytes(0xff, 0xd8, 0xff), "inline"], ["a.png", "png", bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a), "inline"],
    ["a.webp", "webp", new TextEncoder().encode("RIFF1234WEBPVP8 "), "inline"], ["a.txt", "txt", new TextEncoder().encode("नोट्स"), "inline"],
  ];
  const send = async (name: string, ext: FileExt, body: Uint8Array) => {
    const { key, url } = await createUploadIntent(admin, { fileName: name, size: body.byteLength, contentType: CONTENT_TYPES[ext] });
    expect((await put(url, body)).status).toBe(200);
    return key;
  };
  it.each(samples)("stores and serves %s", async (name, ext, body, disposition) => {
    const key = await send(name, ext, body);
    expect(key.endsWith(`.${ext}`)).toBe(true);
    await claimUpload(admin.id, key);
    const got = await GET(new Request(new URL(await storage().presignGet(key, { fileName: "Notes", ttlSec: 60 }), BASE)));
    expect(got.headers.get("content-disposition")).toBe(`${disposition}; filename="Notes.${ext}"`);
    expect(got.headers.get("content-type")).toBe(ext === "txt" ? "text/plain; charset=utf-8" : CONTENT_TYPES[ext]);
    expect(new Uint8Array(await got.arrayBuffer())).toEqual(body);
  });
  it.each(samples)("refuses a program renamed to %s", async (name, ext) => {
    const key = await send(name, ext, new Uint8Array([0x4d, 0x5a, 0x90, 0, 3, 0, 0, 0, 4, 0, 0, 0, 0xff, 0xff]));
    await expect(claimUpload(admin.id, key)).rejects.toThrow("renamed from another type");
    expect(await storage().head(key)).toBeNull();
  });

  it("makes file names safe for headers", () => {
    expect(safeFileName('Bio "notes"/ch1.pdf')).toBe("Bio notes ch1.pdf");
    expect(safeFileName("रसायन")).toBe("document.pdf");
    expect(safeFileName("रसायन.docx", "docx")).toBe("document.docx");
    expect(safeFileName("Physics")).toBe("Physics.pdf");
  });
});
