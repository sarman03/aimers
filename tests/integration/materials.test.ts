import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { PUT } from "@/app/api/storage/local/route";
import { AuditLog, Batch, Chapter, Course, Enrolment, ExamCategory, Material, Subject, TeacherAssignment } from "@/lib/db/models";
import { canOpen, listMaterialsForStudent } from "@/lib/materials/access";
import {
  createMaterial, deleteMaterial, getMaterialForStaff, listMaterialsForStaff, materialFormOptions, materialSchema, updateMaterial, type MaterialInput,
} from "@/lib/materials/materials";
import { storage } from "@/lib/storage";
import { createUploadIntent } from "@/lib/storage/uploads";

let dir = "";
beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "aimers-materials-"));
  process.env.LOCAL_STORAGE_DIR = dir;
  await startTestDB();
});
afterAll(async () => {
  await stopTestDB();
  await rm(dir, { recursive: true, force: true });
});
beforeEach(clearTestDB);

const DAY = 86_400_000;
const PDF = new TextEncoder().encode("%PDF-1.7\nhello\n%%EOF\n");

async function uploaded(user: { id: string; role: "admin" | "teacher" }, body = PDF, fileName = "scan_001.pdf", contentType = "application/pdf") {
  const { key, url } = await createUploadIntent(user, { fileName, size: body.byteLength, contentType });
  const res = await PUT(new Request(new URL(url, "http://localhost"), { method: "PUT", body: body as BodyInit, duplex: "half" } as RequestInit));
  expect(res.status).toBe(200);
  return key;
}

async function setup() {
  const cat = await ExamCategory.create({ name: "PAU CET", shortName: "PAU CET", slug: "pau-cet" });
  const course = await Course.create({ title: "Crash", slug: "crash", examCategory: cat._id, price: 1 });
  const [a, b] = await Batch.create([{ course: course._id, name: "Morning", startDate: new Date() }, { course: course._id, name: "Evening", startDate: new Date() }]);
  const [bio, chem] = await Subject.create([{ name: "Biology" }, { name: "Chemistry" }]);
  const cell = await Chapter.create({ name: "Cell", subject: bio._id });
  const users = mongoose.connection.db!.collection("users");
  const ins = async (doc: Record<string, unknown>) => (await users.insertOne(doc)).insertedId.toString();
  const admin = { id: await ins({ email: "a@x.com", role: "admin" }), role: "admin" as const };
  const teacher = { id: await ins({ email: "t@x.com", role: "teacher" }), role: "teacher" as const };
  const teacher2 = { id: await ins({ email: "t2@x.com", role: "teacher" }), role: "teacher" as const };
  const student = { id: await ins({ email: "s@x.com", role: "student" }), role: "student" as const };
  const other = { id: await ins({ email: "o@x.com", role: "student" }), role: "student" as const };
  await TeacherAssignment.create({ teacher: teacher.id, batch: a._id, subjects: [bio._id] });
  await Enrolment.create({ student: student.id, course: course._id, batch: a._id, validFrom: new Date(), validUntil: new Date(Date.now() + 30 * DAY), source: "offline" });
  await Enrolment.create({ student: other.id, course: course._id, batch: b._id, validFrom: new Date(), validUntil: new Date(Date.now() + 30 * DAY), source: "offline" });
  const input = (over: Partial<MaterialInput> = {}): MaterialInput => ({
    title: "Cell notes", description: "", type: "notes", batches: [a._id.toString()], subjectId: bio._id.toString(),
    chapterId: cell._id.toString(), topicId: null, isFree: false, isPublished: true, fileKey: null, ...over,
  });
  return { course, a, b, bio, chem, cell, admin, teacher, teacher2, student, other, input };
}

describe("material form", () => {
  it("needs a batch unless the material is free", () => {
    const base = { title: "T", type: "notes", subjectId: "a".repeat(24), isPublished: "on" };
    const r = materialSchema.safeParse({ ...base, batches: [] });
    expect(r.success).toBe(false);
    expect(materialSchema.safeParse({ ...base, batches: [], isFree: "on" }).success).toBe(true);
    expect(materialSchema.safeParse({ ...base, batches: ["b".repeat(24)], type: "video" }).success).toBe(false);
  });
});

describe("managing materials", () => {
  it("creates a material from a claimed upload and audits it", async () => {
    const s = await setup();
    await expect(createMaterial(s.input(), s.admin)).rejects.toMatchObject({ field: "file" });
    const id = await createMaterial(s.input({ fileKey: await uploaded(s.admin) }), s.admin);
    const m = await Material.findById(id).lean();
    expect(m).toMatchObject({ title: "Cell notes", fileName: "scan_001.pdf", fileSize: PDF.byteLength, isFree: false });
    expect(m!.courses.map(String)).toEqual([s.course._id.toString()]);
    expect(await AuditLog.countDocuments({ action: "material.created", targetId: id })).toBe(1);
    // Another user's upload can't be attached.
    const key = await uploaded(s.teacher);
    await expect(createMaterial(s.input({ fileKey: key }), s.admin)).rejects.toMatchObject({ field: "file" });
  });

  it("keeps teachers to their batches and subjects, and to their own uploads", async () => {
    const s = await setup();
    const key = await uploaded(s.teacher);
    await expect(createMaterial(s.input({ fileKey: key, batches: [s.b._id.toString()] }), s.teacher)).rejects.toMatchObject({ field: "batches" });
    await expect(createMaterial(s.input({ fileKey: key, subjectId: s.chem._id.toString(), chapterId: null }), s.teacher)).rejects.toMatchObject({ field: "batches" });
    await expect(createMaterial(s.input({ fileKey: key, batches: [], isFree: true }), s.teacher)).rejects.toMatchObject({ field: "batches" });
    const mine = await createMaterial(s.input({ fileKey: key }), s.teacher);
    const adminOwn = await createMaterial(s.input({ title: "Admin sheet", fileKey: await uploaded(s.admin) }), s.admin);

    // Both are visible to the teacher (same batch); only theirs is editable.
    const list = await listMaterialsForStaff(s.teacher);
    expect(list.rows.map((r) => [r.title, r.canEdit])).toEqual([["Admin sheet", false], ["Cell notes", true]]);
    expect(await getMaterialForStaff(s.teacher, adminOwn)).toBeNull();
    await expect(updateMaterial(adminOwn, s.input(), s.teacher)).rejects.toThrow("only change materials you uploaded");
    await expect(deleteMaterial(adminOwn, s.teacher)).rejects.toThrow("only change materials you uploaded");
    expect((await listMaterialsForStaff(s.teacher2)).rows).toHaveLength(0);

    const opts = await materialFormOptions(s.teacher);
    expect(opts.batches.map((b) => b.value)).toEqual([s.a._id.toString()]);
    expect(opts.subjects.map((x) => x.label)).toEqual(["Biology"]);
    expect(opts.canMakeGeneral).toBe(false);
    expect(mine).toBeTruthy();
  });

  it("replaces the file on edit and deletes stored files", async () => {
    const s = await setup();
    const first = await uploaded(s.admin);
    const id = await createMaterial(s.input({ fileKey: first }), s.admin);
    await updateMaterial(id, s.input({ title: "Cell notes v2" }), s.admin);
    expect(await storage().head(first)).not.toBeNull();
    const second = await uploaded(s.admin);
    await updateMaterial(id, s.input({ title: "Cell notes v2", fileKey: second }), s.admin);
    expect(await storage().head(first)).toBeNull();
    expect((await Material.findById(id).lean())!.fileKey).toBe(second);
    await deleteMaterial(id, s.admin);
    expect(await storage().head(second)).toBeNull();
    expect(await Material.countDocuments()).toBe(0);
  });

  it("filters the staff list", async () => {
    const s = await setup();
    await createMaterial(s.input({ fileKey: await uploaded(s.admin) }), s.admin);
    await createMaterial(s.input({ title: "PYQ 2024", type: "pyq", fileKey: await uploaded(s.admin) }), s.admin);
    expect((await listMaterialsForStaff(s.admin, { type: "pyq" })).rows.map((r) => r.title)).toEqual(["PYQ 2024"]);
    expect((await listMaterialsForStaff(s.admin, { q: "cell" })).rows.map((r) => r.title)).toEqual(["Cell notes"]);
    expect((await listMaterialsForStaff(s.admin, { batch: s.b._id.toString() })).total).toBe(0);
  });
});

describe("student access", () => {
  it("lists published materials for active batches plus free ones", async () => {
    const s = await setup();
    await createMaterial(s.input({ title: "Morning notes", fileKey: await uploaded(s.admin) }), s.admin);
    await createMaterial(s.input({ title: "Evening notes", batches: [s.b._id.toString()], fileKey: await uploaded(s.admin) }), s.admin);
    await createMaterial(s.input({ title: "Draft", isPublished: false, fileKey: await uploaded(s.admin) }), s.admin);
    await createMaterial(s.input({ title: "Syllabus", batches: [], isFree: true, chapterId: null, fileKey: await uploaded(s.admin) }), s.admin);

    const r = await listMaterialsForStudent(s.student.id);
    expect(r.items.map((i) => i.title).sort()).toEqual(["Morning notes", "Syllabus"]);
    expect(r.options.courses.map((c) => c.label)).toEqual(["Crash"]);
    expect(JSON.stringify(r)).not.toContain("materials/");
    expect((await listMaterialsForStudent(s.student.id, { course: s.course._id.toString() })).items.map((i) => i.title)).toEqual(["Morning notes"]);

    await Enrolment.updateOne({ student: s.student.id }, { $set: { validUntil: new Date(Date.now() - 1000) } });
    expect((await listMaterialsForStudent(s.student.id)).items.map((i) => i.title)).toEqual(["Syllabus"]);
  });

  it("hides older files the viewer can't show from students, but not from staff", async () => {
    const s = await setup();
    const id = await createMaterial(s.input({ fileKey: await uploaded(s.admin) }), s.admin);
    await Material.updateOne({ _id: id }, { $set: { fileName: "ch1.PPTX" } });
    expect(await canOpen(s.student, id)).toEqual({ ok: false, reason: "not_found" });
    const list = await listMaterialsForStudent(s.student.id);
    expect(list.items).toEqual([]);
    expect(list.options.subjects).toEqual([]);
    expect(await canOpen(s.admin, id)).toMatchObject({ ok: true, fileName: "Cell notes.pptx" });
    await Material.updateOne({ _id: id }, { $set: { fileName: "ch1.JPEG" } });
    expect(await canOpen(s.student, id)).toMatchObject({ ok: true });
    expect((await listMaterialsForStudent(s.student.id)).items[0].format).toBe("JPG");
  });

  it("decides who may open what for every role", async () => {
    const s = await setup();
    const paid = await createMaterial(s.input({ fileKey: await uploaded(s.admin) }), s.admin);
    const free = await createMaterial(s.input({ title: "Free sheet", batches: [s.b._id.toString()], isFree: true, fileKey: await uploaded(s.admin) }), s.admin);
    const draft = await createMaterial(s.input({ title: "Draft", isPublished: false, fileKey: await uploaded(s.admin) }), s.admin);

    expect(await canOpen(s.student, paid)).toMatchObject({ ok: true, fileName: "Cell notes.pdf" });
    expect(await canOpen(s.other, paid)).toEqual({ ok: false, reason: "forbidden" });
    expect(await canOpen(s.other, free)).toMatchObject({ ok: true });
    expect(await canOpen(s.student, draft)).toEqual({ ok: false, reason: "not_found" });
    expect(await canOpen(s.teacher, draft)).toMatchObject({ ok: true });
    expect(await canOpen(s.teacher2, paid)).toEqual({ ok: false, reason: "forbidden" });
    expect(await canOpen(s.admin, draft)).toMatchObject({ ok: true });
    expect(await canOpen(s.student, "nope")).toEqual({ ok: false, reason: "not_found" });

    await Enrolment.updateOne({ student: s.student.id }, { $set: { status: "suspended" } });
    expect(await canOpen(s.student, paid)).toEqual({ ok: false, reason: "forbidden" });
  });
});
