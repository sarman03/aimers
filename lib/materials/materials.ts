import mongoose, { type Types } from "mongoose";
import { z } from "zod";
import { batchLabels } from "@/lib/admin/classes/classes";
import type { Actor } from "@/lib/admin/actor";
import { AdminRuleError, FieldError, NotFoundError } from "@/lib/admin/errors";
import { checkbox, objectId, optionalText, requiredText } from "@/lib/admin/form-data";
import { writeAudit } from "@/lib/audit/write-audit";
import { assertCourseBatches, onlyCourseBatches } from "@/lib/admin/catalog/series-batches";
import { connectDB } from "@/lib/db/connect";
import { Batch, Chapter, MATERIAL_TYPES, Material, Subject, TeacherAssignment, Topic, type MaterialDoc } from "@/lib/db/models";
import { storage } from "@/lib/storage";
import { UploadError, claimUpload } from "@/lib/storage/uploads";
import { MATERIAL_TYPE_LABELS } from "./labels";

const PAGE_SIZE = 25;
const oid = (id: string) => new mongoose.Types.ObjectId(id);
const optionalId = z.preprocess((v) => (v === "" || v == null ? null : v), objectId.nullable());
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const materialSchema = z
  .object({
    title: requiredText("Title", 150),
    description: optionalText(1000),
    type: z.enum(MATERIAL_TYPES, { error: "Choose a type" }),
    batches: z.array(objectId).default([]),
    subjectId: objectId,
    chapterId: optionalId,
    topicId: optionalId,
    isFree: checkbox,
    isPublished: checkbox,
    fileKey: z.preprocess((v) => (v === "" || v == null ? null : v), z.string().max(200).nullable()),
  })
  .superRefine((v, ctx) => {
    if (v.batches.length === 0 && !v.isFree) ctx.addIssue({ code: "custom", path: ["batches"], message: "Choose at least one batch, or mark it free for everyone" });
  });
export type MaterialInput = z.infer<typeof materialSchema>;

export type StaffMaterialRow = {
  id: string; title: string; description: string; type: MaterialDoc["type"]; typeLabel: string;
  subject: string; chapter: string; topic: string; subjectId: string; chapterId: string; topicId: string;
  batches: { id: string; label: string }[]; fileName: string; fileSize: number;
  isFree: boolean; isPublished: boolean; downloads: number; createdAt: string; mine: boolean; canEdit: boolean;
};

type LeanMaterial = MaterialDoc & { _id: Types.ObjectId; createdAt: Date };

async function toRows(docs: LeanMaterial[], actor: Actor): Promise<StaffMaterialRow[]> {
  const [labels, subjects, chapters, topics] = await Promise.all([
    batchLabels(docs.flatMap((d) => d.batches)),
    Subject.find({ _id: { $in: docs.map((d) => d.subject) } }, { name: 1 }).lean(),
    Chapter.find({ _id: { $in: docs.map((d) => d.chapter).filter(Boolean) } }, { name: 1 }).lean(),
    Topic.find({ _id: { $in: docs.map((d) => d.topic).filter(Boolean) } }, { name: 1 }).lean(),
  ]);
  const name = (list: { _id: Types.ObjectId; name: string }[]) => new Map(list.map((x) => [x._id.toString(), x.name]));
  const [s, ch, t] = [name(subjects), name(chapters), name(topics)];
  return docs.map((d) => {
    const mine = d.uploadedBy.toString() === actor.id;
    return {
      id: d._id.toString(),
      title: d.title,
      description: d.description ?? "",
      type: d.type,
      typeLabel: MATERIAL_TYPE_LABELS[d.type],
      subject: s.get(d.subject.toString()) ?? "Subject removed",
      chapter: d.chapter ? (ch.get(d.chapter.toString()) ?? "") : "",
      topic: d.topic ? (t.get(d.topic.toString()) ?? "") : "",
      subjectId: d.subject.toString(),
      chapterId: d.chapter?.toString() ?? "",
      topicId: d.topic?.toString() ?? "",
      batches: d.batches.map((b) => ({ id: b.toString(), label: labels.get(b.toString()) ?? "Batch removed" })),
      fileName: d.fileName,
      fileSize: d.fileSize,
      isFree: d.isFree ?? false,
      isPublished: d.isPublished ?? true,
      downloads: d.downloads ?? 0,
      createdAt: d.createdAt.toISOString(),
      mine,
      canEdit: actor.role === "admin" || mine,
    };
  });
}

/** Teachers see what they uploaded plus everything for their assigned batches; admins see everything. */
async function scopeFilter(actor: Actor): Promise<Record<string, unknown>> {
  if (actor.role === "admin") return {};
  const batches = await TeacherAssignment.distinct("batch", { teacher: actor.id });
  return { $or: [{ uploadedBy: oid(actor.id) }, { batches: { $in: batches } }] };
}

export type MaterialFilters = { q?: string; type?: string; subject?: string; batch?: string; page?: number };

export async function listMaterialsForStaff(actor: Actor, f: MaterialFilters = {}) {
  await connectDB();
  const page = Math.max(1, Math.floor(f.page ?? 1) || 1);
  const and: Record<string, unknown>[] = [await scopeFilter(actor)];
  if (f.q?.trim()) and.push({ title: { $regex: escapeRe(f.q.trim().slice(0, 100)), $options: "i" } });
  if (f.type && (MATERIAL_TYPES as readonly string[]).includes(f.type)) and.push({ type: f.type });
  if (f.subject && mongoose.isValidObjectId(f.subject)) and.push({ subject: oid(f.subject) });
  if (f.batch && mongoose.isValidObjectId(f.batch)) and.push({ batches: oid(f.batch) });
  const filter = { $and: and };
  const [docs, total] = await Promise.all([
    Material.find(filter).sort({ createdAt: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).lean<LeanMaterial[]>(),
    Material.countDocuments(filter),
  ]);
  return { rows: await toRows(docs, actor), total, pageSize: PAGE_SIZE };
}

/** One material for the edit page. Teachers may only open what they uploaded. */
export async function getMaterialForStaff(actor: Actor, id: string): Promise<StaffMaterialRow | null> {
  if (!mongoose.isValidObjectId(id)) return null;
  await connectDB();
  const d = await Material.findById(id).lean<LeanMaterial>();
  if (!d || (actor.role !== "admin" && d.uploadedBy.toString() !== actor.id)) return null;
  return (await toRows([d], actor))[0];
}

async function checkRefs(input: MaterialInput) {
  const batches = [...new Set(input.batches)];
  if ((await Batch.countDocuments({ _id: { $in: batches } })) !== batches.length) throw new FieldError("batches", "A chosen batch no longer exists");
  await assertCourseBatches(batches);
  if (!(await Subject.exists({ _id: input.subjectId }))) throw new FieldError("subjectId", "This subject no longer exists");
  if (input.chapterId && !(await Chapter.exists({ _id: input.chapterId, subject: input.subjectId }))) throw new FieldError("chapterId", "Choose a chapter of this subject");
  if (input.topicId) {
    if (!input.chapterId) throw new FieldError("topicId", "Choose the chapter first");
    if (!(await Topic.exists({ _id: input.topicId, chapter: input.chapterId }))) throw new FieldError("topicId", "Choose a topic of this chapter");
  }
}

/** A teacher may only publish to batches they're assigned to, for a subject they teach there. */
async function checkScope(actor: Actor, input: MaterialInput) {
  if (actor.role === "admin") return;
  if (actor.role !== "teacher") throw new AdminRuleError("Only staff can manage study materials.");
  if (input.batches.length === 0) throw new FieldError("batches", "Choose at least one of your batches");
  const ok = await TeacherAssignment.countDocuments({ teacher: actor.id, batch: { $in: input.batches }, subjects: oid(input.subjectId) });
  if (ok !== new Set(input.batches).size) throw new FieldError("batches", "You can only add materials to your own batches, for a subject you teach there");
}

async function claimFile(actor: Actor, key: string) {
  try {
    return await claimUpload(actor.id, key);
  } catch (err) {
    if (err instanceof UploadError) throw new FieldError("file", err.message);
    throw err;
  }
}

async function fields(input: MaterialInput) {
  const batches = [...new Set(input.batches)].map(oid);
  const courses = await Batch.distinct("course", { _id: { $in: batches } });
  return {
    title: input.title,
    description: input.description,
    type: input.type,
    batches,
    courses,
    subject: oid(input.subjectId),
    chapter: input.chapterId ? oid(input.chapterId) : null,
    topic: input.topicId ? oid(input.topicId) : null,
    isFree: input.isFree,
    isPublished: input.isPublished,
  };
}

const audit = (actor: Actor, action: string, id: string, meta: Record<string, unknown> = {}) =>
  writeAudit({ actorId: actor.id, actorRole: actor.role, action: `material.${action}`, targetType: "material", targetId: id, meta });

async function removeQuietly(key: string) {
  try {
    await storage().remove(key);
  } catch (err) {
    console.error(`[materials] could not delete stored file ${key}`, err);
  }
}

export async function createMaterial(input: MaterialInput, actor: Actor): Promise<string> {
  await connectDB();
  if (!input.fileKey) throw new FieldError("file", "Choose a file to upload");
  await checkRefs(input);
  await checkScope(actor, input);
  const file = await claimFile(actor, input.fileKey);
  const doc = await Material.create({ ...(await fields(input)), fileKey: file.key, fileName: file.fileName, fileSize: file.size, uploadedBy: oid(actor.id) });
  await audit(actor, "created", doc._id.toString(), { title: input.title, size: file.size });
  return doc._id.toString();
}

async function ownedMaterial(actor: Actor, id: string) {
  if (!mongoose.isValidObjectId(id)) throw new NotFoundError("This material");
  const m = await Material.findById(id, { uploadedBy: 1, fileKey: 1, title: 1 }).lean();
  if (!m) throw new NotFoundError("This material");
  if (actor.role !== "admin" && m.uploadedBy.toString() !== actor.id) throw new AdminRuleError("You can only change materials you uploaded.");
  return m;
}

/** Saves the details; with a new fileKey it also replaces the file (the old one is deleted after the save). */
export async function updateMaterial(id: string, input: MaterialInput, actor: Actor): Promise<void> {
  await connectDB();
  const before = await ownedMaterial(actor, id);
  await checkRefs(input);
  await checkScope(actor, input);
  const set: Record<string, unknown> = await fields(input);
  if (input.fileKey && input.fileKey !== before.fileKey) {
    const file = await claimFile(actor, input.fileKey);
    Object.assign(set, { fileKey: file.key, fileName: file.fileName, fileSize: file.size });
  }
  await Material.updateOne({ _id: id }, { $set: set });
  if (set.fileKey) await removeQuietly(before.fileKey);
  await audit(actor, "updated", id, set.fileKey ? { fileReplaced: true } : {});
}

export async function deleteMaterial(id: string, actor: Actor): Promise<void> {
  await connectDB();
  const m = await ownedMaterial(actor, id);
  await Material.deleteOne({ _id: id });
  await removeQuietly(m.fileKey);
  await audit(actor, "deleted", id, { title: m.title });
}

/** Form options. Teachers get only their assigned batches and the subjects they teach in them. */
export async function materialFormOptions(actor: Actor) {
  await connectDB();
  let batchIds: Types.ObjectId[];
  let subjectFilter: Record<string, unknown> = {};
  if (actor.role === "admin") {
    batchIds = (await Batch.find({}, { _id: 1 }).sort({ startDate: -1 }).lean()).map((b) => b._id);
  } else {
    const rows = await TeacherAssignment.find({ teacher: actor.id }).lean();
    batchIds = rows.map((r) => r.batch);
    subjectFilter = { _id: { $in: rows.flatMap((r) => r.subjects) } };
  }
  const [labels, subjects] = await Promise.all([batchLabels(batchIds), Subject.find(subjectFilter, { name: 1 }).sort({ name: 1 }).lean()]);
  const subjectIds = subjects.map((s) => s._id);
  const [chapters, topics] = await Promise.all([
    Chapter.find({ subject: { $in: subjectIds } }, { name: 1, subject: 1 }).sort({ order: 1, name: 1 }).lean(),
    Topic.find({}, { name: 1, chapter: 1 }).sort({ order: 1, name: 1 }).lean(),
  ]);
  const chapterIds = new Set(chapters.map((c) => c._id.toString()));
  return {
    batches: (await onlyCourseBatches(batchIds)).map((b) => ({ value: b.toString(), label: labels.get(b.toString()) ?? "Batch" })).sort((a, b) => a.label.localeCompare(b.label)),
    subjects: subjects.map((s) => ({ value: s._id.toString(), label: s.name })),
    chapters: chapters.map((c) => ({ value: c._id.toString(), label: c.name, parent: c.subject.toString() })),
    topics: topics.filter((t) => chapterIds.has(t.chapter.toString())).map((t) => ({ value: t._id.toString(), label: t.name, parent: t.chapter.toString() })),
    canMakeGeneral: actor.role === "admin",
  };
}
export type MaterialFormOptions = Awaited<ReturnType<typeof materialFormOptions>>;
