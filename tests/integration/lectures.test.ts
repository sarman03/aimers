import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { examWorld } from "../helpers/exams";
import { GET, PUT } from "@/app/api/storage/local/route";
import { AuditLog, Enrolment, Lecture, LectureProgress, LiveClass } from "@/lib/db/models";
import { listClassesForBatches } from "@/lib/classes/student";
import { canWatch, continueWatching, lectureForStudent, listLecturesForStudent, saveProgress } from "@/lib/lectures/access";
import {
  createLecture, deleteLecture, getLectureForStaff, lectureFormOptions, lectureSchema, listLecturesForStaff, updateLecture, type LectureInput,
} from "@/lib/lectures/lectures";
import { MAX_VIDEO_BYTES, VIDEO_URL_TTL_SEC, storage } from "@/lib/storage";
import { claimUpload, createUploadIntent } from "@/lib/storage/uploads";

let dir = "";
beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "aimers-lectures-"));
  process.env.LOCAL_STORAGE_DIR = dir;
  await startTestDB();
});
afterAll(async () => {
  await stopTestDB();
  await rm(dir, { recursive: true, force: true });
});
beforeEach(clearTestDB);

const MIN = 60_000;
// An MP4 starts with a box size then "ftyp"; the rest is padding for these tests.
const MP4 = new Uint8Array([0, 0, 0, 0x18, ...new TextEncoder().encode("ftypmp42"), ...new Array(200).fill(7)]);
const WEBM = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, ...new Array(60).fill(1)]);

async function uploaded(user: { id: string; role: "admin" | "teacher" }, body = MP4, name = "lecture.mp4", type = "video/mp4") {
  const { key, url } = await createUploadIntent(user, { fileName: name, size: body.byteLength, contentType: type, purpose: "lecture" });
  const res = await PUT(new Request(new URL(url, "http://localhost"), { method: "PUT", body: body as BodyInit, duplex: "half" } as RequestInit));
  expect(res.status).toBe(200);
  return key;
}

async function world() {
  const w = await examWorld();
  const input = (over: Partial<LectureInput> = {}): LectureInput => ({
    title: "Cell structure, part 1", description: "", batches: [w.a._id.toString()], subjectId: w.bio._id.toString(),
    chapterId: w.cell._id.toString(), topicId: null, liveClassId: null, isFree: false, isPublished: true, videoKey: null, durationSec: 3000, ...over,
  });
  return { ...w, input };
}

describe("video uploads", () => {
  it("accepts staff MP4, MOV and WebM videos up to 2 GB, and keeps documents for materials", async () => {
    const w = await world();
    const ok = { fileName: "Lecture 1.mp4", size: 1000, contentType: "video/mp4", purpose: "lecture" };
    const r = await createUploadIntent(w.teacher, ok);
    expect(r.key).toMatch(/^lectures\/\d{4}\/[A-Za-z0-9_-]{24}\.mp4$/);
    expect(r.maxBytes).toBe(MAX_VIDEO_BYTES);
    expect((await createUploadIntent(w.admin, { ...ok, fileName: "a.webm", contentType: "video/webm" })).key).toMatch(/\.webm$/);
    await expect(createUploadIntent(w.admin, { ...ok, fileName: "a.mkv", contentType: "video/x-matroska" })).rejects.toThrow(/Remux Recordings.*Allowed for lectures: MP4, MOV or WebM, up to 2 GB/);
    expect((await createUploadIntent(w.admin, { ...ok, fileName: "IMG_1.MOV", contentType: "video/quicktime" })).key).toMatch(/\.mov$/);
    await expect(createUploadIntent(w.admin, { ...ok, fileName: "a.webm" })).rejects.toThrow("Allowed for lectures"); // type and name disagree
    await expect(createUploadIntent(w.admin, { ...ok, size: MAX_VIDEO_BYTES + 1 })).rejects.toThrow("2 GB");
    await expect(createUploadIntent(w.student, ok)).rejects.toMatchObject({ status: 403 });
    // A video can't be uploaded as a material.
    await expect(createUploadIntent(w.admin, { ...ok, purpose: "material" })).rejects.toThrow("Allowed for study material");
  });

  it("claims only real videos, for the purpose they were uploaded for", async () => {
    const w = await world();
    const key = await uploaded(w.admin);
    await expect(claimUpload(w.admin.id, key, "material")).rejects.toThrow("expired or was not found");
    expect(await claimUpload(w.admin.id, key, "lecture")).toMatchObject({ key, size: MP4.byteLength, fileName: "lecture.mp4" });
    const webm = await uploaded(w.admin, WEBM, "a.webm", "video/webm");
    expect((await claimUpload(w.admin.id, webm, "lecture")).size).toBe(WEBM.byteLength);
    const fake = await uploaded(w.admin, new TextEncoder().encode("this is not a video at all, honest"));
    await expect(claimUpload(w.admin.id, fake, "lecture")).rejects.toThrow("renamed from another type. Allowed for lectures");
    expect(await storage().head(fake)).toBeNull();
    // MKV and WebM start with the same four bytes.
    const mkv = await uploaded(w.admin, new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0xa3, 0x42, 0x82, 0x88, ...new TextEncoder().encode("matroska")]), "a.webm", "video/webm");
    await expect(claimUpload(w.admin.id, mkv, "lecture")).rejects.toThrow("renamed from another type");
    // MOV is served as MP4, which every browser accepts.
    const mov = await uploaded(w.admin, new Uint8Array([0, 0, 0, 0x14, ...new TextEncoder().encode("ftypqt  ")]), "a.mov", "video/quicktime");
    await claimUpload(w.admin.id, mov, "lecture");
    const served = await GET(new Request(new URL(await storage().presignGet(mov, { fileName: "A", ttlSec: 60 }), "http://localhost")));
    expect(served.headers.get("content-type")).toBe("video/mp4");
  });

  it("serves byte ranges from the local store, so videos can seek", async () => {
    const w = await world();
    const key = await uploaded(w.admin);
    const url = await storage().presignGet(key, { fileName: "Cell structure", ttlSec: VIDEO_URL_TTL_SEC });
    const full = await GET(new Request(new URL(url, "http://localhost")));
    expect(full.headers.get("content-type")).toBe("video/mp4");
    expect(full.headers.get("content-disposition")).toBe('inline; filename="Cell structure.mp4"');
    expect(full.headers.get("accept-ranges")).toBe("bytes");
    const part = await GET(new Request(new URL(url, "http://localhost"), { headers: { range: "bytes=4-11" } }));
    expect(part.status).toBe(206);
    expect(part.headers.get("content-range")).toBe(`bytes 4-11/${MP4.byteLength}`);
    expect(new TextDecoder().decode(await part.arrayBuffer())).toBe("ftypmp42");
    const tail = await GET(new Request(new URL(url, "http://localhost"), { headers: { range: "bytes=-10" } }));
    expect((await tail.arrayBuffer()).byteLength).toBe(10);
    expect((await GET(new Request(new URL(url, "http://localhost"), { headers: { range: "bytes=999999-" } }))).status).toBe(416);
  });
});

describe("lectures for staff", () => {
  it("validates the form", () => {
    const r = lectureSchema.safeParse({ title: "", subjectId: "", batches: [] });
    expect(Object.keys(r.error!.flatten().fieldErrors)).toEqual(expect.arrayContaining(["title", "subjectId", "batches"]));
    expect(lectureSchema.safeParse({ title: "Free demo", subjectId: "a".repeat(24), isFree: "on", durationSec: "" }).success).toBe(true);
  });

  it("creates, lists, edits, replaces the video and deletes it with its progress", async () => {
    const w = await world();
    await expect(createLecture(w.input(), w.admin)).rejects.toThrow("Choose a video to upload");
    const id = await createLecture(w.input({ videoKey: await uploaded(w.admin) }), w.admin);
    const row = (await getLectureForStaff(w.admin, id))!;
    expect(row).toMatchObject({ title: "Cell structure, part 1", subject: "Biology", chapter: "Cell", durationSec: 3000, viewers: 0, batches: [{ label: "Crash: Morning" }] });
    expect((await listLecturesForStaff(w.admin, { q: "part 1" })).total).toBe(1);

    const oldKey = (await Lecture.findById(id).lean())!.videoKey;
    await updateLecture(id, w.input({ title: "Cell structure", videoKey: await uploaded(w.admin), durationSec: 1800 }), w.admin);
    const after = (await Lecture.findById(id).lean())!;
    expect(after).toMatchObject({ title: "Cell structure", durationSec: 1800 });
    expect(after.videoKey).not.toBe(oldKey);
    expect(await storage().head(oldKey)).toBeNull();

    await saveProgress(w.student.id, id, { positionSec: 100, durationSec: 1800 });
    expect((await getLectureForStaff(w.admin, id))!.viewers).toBe(1);
    await deleteLecture(id, w.admin);
    expect(await Lecture.countDocuments()).toBe(0);
    expect(await LectureProgress.countDocuments()).toBe(0);
    expect(await storage().head(after.videoKey)).toBeNull();
    expect((await AuditLog.find().lean()).map((a) => a.action)).toEqual(["lecture.created", "lecture.updated", "lecture.deleted"]);
  });

  it("keeps teachers to their batches, subjects, classes and own uploads", async () => {
    const w = await world();
    const key = await uploaded(w.teacher);
    await expect(createLecture(w.input({ batches: [w.b._id.toString()], videoKey: key }), w.teacher)).rejects.toThrow("your own batches");
    await expect(createLecture(w.input({ subjectId: w.chem._id.toString(), chapterId: null, videoKey: key }), w.teacher)).rejects.toThrow("a subject you teach there");
    const other = await LiveClass.create({ title: "Evening class", batches: [w.b._id], subject: w.bio._id, startAt: new Date(Date.now() - 90 * MIN), meetingUrl: "https://x.y/z" });
    await expect(createLecture(w.input({ liveClassId: other._id.toString(), videoKey: key }), w.teacher)).rejects.toThrow("Choose one of your own classes");
    const id = await createLecture(w.input({ videoKey: key }), w.teacher);

    expect(await getLectureForStaff(w.teacher2, id)).toBeNull();
    await expect(updateLecture(id, w.input(), w.teacher2)).rejects.toThrow("only change lectures you uploaded");
    await expect(deleteLecture(id, w.teacher2)).rejects.toThrow("only change lectures you uploaded");
    const adminId = await createLecture(w.input({ videoKey: await uploaded(w.admin) }), w.admin);
    // Tara sees both (her batch); she can edit only hers.
    const rows = (await listLecturesForStaff(w.teacher)).rows;
    expect(rows.map((r) => [r.id, r.canEdit])).toEqual(expect.arrayContaining([[id, true], [adminId, false]]));
    expect((await listLecturesForStaff(w.teacher2)).total).toBe(0);
    // Her class list for "recording of" has only her batch's classes.
    const mine = await LiveClass.create({ title: "Morning class", batches: [w.a._id], subject: w.bio._id, startAt: new Date(Date.now() - 60 * MIN), meetingUrl: "https://x.y/z" });
    expect((await lectureFormOptions(w.teacher)).classes.map((c) => c.value)).toEqual([mine._id.toString()]);
  });
});

describe("lectures for students", () => {
  it("shows published lectures for their active batches and free ones, and decides who may watch", async () => {
    const w = await world();
    const mine = await createLecture(w.input({ videoKey: await uploaded(w.admin) }), w.admin);
    const evening = await createLecture(w.input({ title: "Evening only", batches: [w.b._id.toString()], videoKey: await uploaded(w.admin) }), w.admin);
    const free = await createLecture(w.input({ title: "Free demo", batches: [], isFree: true, videoKey: await uploaded(w.admin) }), w.admin);
    const draft = await createLecture(w.input({ title: "Draft", isPublished: false, videoKey: await uploaded(w.admin) }), w.admin);

    expect((await listLecturesForStudent(w.student.id)).items.map((i) => i.title).sort()).toEqual(["Cell structure, part 1", "Free demo"]);
    expect(await canWatch(w.student, mine)).toMatchObject({ ok: true });
    expect(await canWatch(w.student, free)).toMatchObject({ ok: true });
    expect(await canWatch(w.student, evening)).toEqual({ ok: false, reason: "forbidden" });
    expect(await canWatch(w.student, draft)).toEqual({ ok: false, reason: "not_found" });
    expect(await canWatch(w.teacher, evening)).toEqual({ ok: false, reason: "forbidden" });
    expect(await canWatch(w.teacher, draft)).toMatchObject({ ok: true });
    expect(await canWatch(w.admin, evening)).toMatchObject({ ok: true });

    await Enrolment.updateOne({ student: w.student.id }, { $set: { validUntil: new Date(Date.now() - MIN) } });
    expect(await canWatch(w.student, mine)).toEqual({ ok: false, reason: "forbidden" });
    expect((await listLecturesForStudent(w.student.id)).items.map((i) => i.title)).toEqual(["Free demo"]);
  });

  it("saves progress, completes at 90%, and offers to continue", async () => {
    const w = await world();
    const a = await createLecture(w.input({ videoKey: await uploaded(w.admin) }), w.admin);
    const b = await createLecture(w.input({ title: "Part 2", durationSec: null, videoKey: await uploaded(w.admin) }), w.admin);

    await saveProgress(w.student.id, a, { positionSec: 600, durationSec: 3000 });
    let view = (await lectureForStudent(w.student.id, a))!;
    expect(view.lecture.progress).toMatchObject({ positionSec: 600, percent: 20, completed: false });
    expect(view.more.map((m) => m.title)).toEqual(["Part 2"]);
    expect((await continueWatching(w.student.id))!.id).toBe(a);

    // Watching part 2 fills in its unknown length.
    await saveProgress(w.student.id, b, { positionSec: 30, durationSec: 1200 });
    expect((await Lecture.findById(b).lean())!.durationSec).toBe(1200);
    expect((await continueWatching(w.student.id))!.id).toBe(b);

    await saveProgress(w.student.id, a, { positionSec: 2750, durationSec: 3000 });
    view = (await lectureForStudent(w.student.id, a))!;
    expect(view.lecture.progress).toMatchObject({ completed: true, percent: 100 });
    // Going back to the start doesn't undo "watched".
    await saveProgress(w.student.id, a, { positionSec: 5, durationSec: 3000 });
    expect((await lectureForStudent(w.student.id, a))!.lecture.progress).toMatchObject({ completed: true, positionSec: 5 });
    await saveProgress(w.student.id, b, { positionSec: 99999, durationSec: 1200, ended: true });
    expect((await LectureProgress.findOne({ lecture: b }).lean())).toMatchObject({ positionSec: 1200, completed: true });
    expect(await continueWatching(w.student.id)).toBeNull();

    const filtered = await listLecturesForStudent(w.student.id, { status: "completed" });
    expect(filtered.items).toHaveLength(2);
    expect((await listLecturesForStudent(w.student.id, { status: "unwatched" })).items).toHaveLength(0);
  });

  it("links a recording to its live class", async () => {
    const w = await world();
    const cls = await LiveClass.create({ title: "Cells live", batches: [w.a._id], subject: w.bio._id, startAt: new Date(Date.now() - 120 * MIN), durationMin: 60, meetingUrl: "https://x.y/z" });
    const id = await createLecture(w.input({ liveClassId: cls._id.toString(), videoKey: await uploaded(w.admin) }), w.admin);
    const [view] = await listClassesForBatches([w.a._id], "past");
    expect(view.recordingId).toBe(id);
    expect((await listLecturesForStudent(w.student.id)).items[0].classDate).toBe(cls.startAt.toISOString());
    await updateLecture(id, w.input({ liveClassId: cls._id.toString(), isPublished: false }), w.admin);
    expect((await listClassesForBatches([w.a._id], "past"))[0].recordingId).toBeNull();
  });
});
