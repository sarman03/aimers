import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { deleteImageByUrl, ImageError, imageFromForm, MAX_UPLOAD_BYTES, readImage, saveImage } from "@/lib/media/images";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const png = (w: number, h: number) => sharp({ create: { width: w, height: h, channels: 3, background: "#0b1f4b" } }).png().toBuffer();
const file = (buf: Buffer | string, name = "a.png", type = "image/png") =>
  new File([typeof buf === "string" ? buf : new Uint8Array(buf)], name, { type });

describe("image store", () => {
  it("resizes to WebP within the max edge and serves it back", async () => {
    const url = await saveImage(file(await png(3000, 1000)), { maxEdge: 1200, actorId: null });
    expect(url).toMatch(/^\/media\/[a-f0-9]{24}$/);
    const img = await readImage(url.split("/").pop()!);
    expect(img?.contentType).toBe("image/webp");
    const meta = await sharp(img!.data).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(["webp", 1200, 400]);
  });

  it("never enlarges small images", async () => {
    const url = await saveImage(file(await png(200, 100)), { maxEdge: 800, actorId: null });
    const meta = await sharp((await readImage(url.split("/").pop()!))!.data).metadata();
    expect([meta.width, meta.height]).toEqual([200, 100]);
  });

  it("rejects files that are not images, whatever their name", async () => {
    await expect(saveImage(file("hello", "evil.png"), { maxEdge: 800, actorId: null })).rejects.toBeInstanceOf(ImageError);
  });

  it("deletes only images it owns", async () => {
    const url = await saveImage(file(await png(10, 10)), { maxEdge: 800, actorId: null });
    await deleteImageByUrl("https://example.com/x.png");
    await deleteImageByUrl(url);
    expect(await readImage(url.split("/").pop()!)).toBeNull();
  });

  it("serves a private image only with its token", async () => {
    const url = await saveImage(file(await png(10, 10)), { maxEdge: 800, actorId: null, private: true });
    expect(url).toMatch(/^\/media\/[a-f0-9]{24}-[a-f0-9]{24}$/);
    const param = url.split("/").pop()!;
    const [id, token] = param.split("-");
    expect(await readImage(param)).not.toBeNull();
    expect(await readImage(id)).toBeNull();
    expect(await readImage(`${id}-${token.replace(/./, (c) => (c === "a" ? "b" : "a"))}`)).toBeNull();
    await deleteImageByUrl(url);
    expect(await readImage(param)).toBeNull();
  });

  it("reads an ImageField submission: keep, replace, remove and size limit", async () => {
    const actor = { maxEdge: 800, actorId: "64b000000000000000000001" };
    const keep = await imageFromForm(new FormData(), "photo", "/media/aaaaaaaaaaaaaaaaaaaaaaaa", actor);
    expect(keep).toEqual({ url: "/media/aaaaaaaaaaaaaaaaaaaaaaaa", uploaded: null, replaced: null });

    const fd = new FormData();
    fd.append("photo", file(await png(50, 50)));
    const rep = await imageFromForm(fd, "photo", "/media/aaaaaaaaaaaaaaaaaaaaaaaa", actor);
    expect(rep.url).toBe(rep.uploaded);
    expect(rep.replaced).toBe("/media/aaaaaaaaaaaaaaaaaaaaaaaa");

    const rm = new FormData();
    rm.append("photoRemove", "on");
    expect(await imageFromForm(rm, "photo", "/media/aaaaaaaaaaaaaaaaaaaaaaaa", actor)).toEqual({ url: null, uploaded: null, replaced: "/media/aaaaaaaaaaaaaaaaaaaaaaaa" });

    const big = new FormData();
    big.append("photo", file(Buffer.alloc(MAX_UPLOAD_BYTES + 1)));
    await expect(imageFromForm(big, "photo", null, actor)).rejects.toThrow("4 MB");
  });
});
