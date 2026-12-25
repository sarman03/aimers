import mongoose, { type Types } from "mongoose";
import { z } from "zod";
import { batchLabels } from "@/lib/admin/classes/classes";
import type { Actor } from "@/lib/admin/actor";
import { AdminRuleError, FieldError, NotFoundError } from "@/lib/admin/errors";
import { checkbox, objectId, optionalText, requiredText } from "@/lib/admin/form-data";
import { writeAudit } from "@/lib/audit/write-audit";
import { facultyIdFor, teachesClass } from "@/lib/classes/access";
import { assertCourseBatches, onlyCourseBatches } from "@/lib/admin/catalog/series-batches";
import { connectDB } from "@/lib/db/connect";
import { APPROVED_CLASS, Batch, Chapter, Lecture, LectureProgress, LiveClass, Subject, TeacherAssignment, Topic, type LectureDoc } from "@/lib/db/models";
import { storage } from "@/lib/storage";
import { UploadError, claimUpload } from "@/lib/storage/uploads";

const PAGE_SIZE = 25;
const DAY = 86_400_000;
/** How far back the "recording of" class list goes. */
const CLASS_LOOKBACK_DAYS = 60;
const oid = (id: string) => new mongoose.Types.ObjectId(id);
const optionalId = z.preprocess((v) => (v === "" || v == null ? null : v), objectId.nullable());
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const lectureSchema = z
  .object({
    title: requiredText("Title", 150),
    description: optionalText(1000),
    batches: z.array(objectId).default([]),
    subjectId: objectId,
    chapterId: optionalId,
    topicId: optionalId,
    liveClassId: optionalId,
    isFree: checkbox,
    isPublished: checkbox,
    videoKey: z.preprocess((v) => (v === "" || v == null ? null : v), z.string().max(200).nullable()),
    durationSec: z.preprocess((v) => (v === "" || v == null ? null : Number(v)), z.number().int().min(1).max(24 * 3600).nullable()),
  })
  .superRefine((v, ctx) => {
    if (v.batches.length === 0 && !v.isFree) ctx.addIssue({ code: "custom", path: ["batches"], message: "Choose at least one batch, or mark it free for everyone" });
  });
export type LectureInput = z.infer<typeof lectureSchema>;

export type StaffLectureRow = {
  id: string; title: string; description: string;
  subject: string; chapter: string; topic: string; subjectId: string; chapterId: string; topicId: string;
  liveClassId: string; liveClass: string;
  batches: { id: string; label: string }[]; videoName: string; videoSize: number; durationSec: number | null;
  isFree: boolean; isPublished: boolean; viewers: number; createdAt: string; mine: boolean; canEdit: boolean;
};

type LeanLecture = LectureDoc & { _id: Types.ObjectId; createdAt: Date };

async function toRows(docs: LeanLecture[], actor: Actor): Promise<StaffLectureRow[]> {
  const ids = docs.map((d) => d._id);
  const [labels, subjects, chapters, topics, classes, viewers] = await Promise.all([
    batchLabels(docs.flatMap((d) => d.batches)),
    Subject.find({ _id: { $in: docs.map((d) => d.subject) } }, { name: 1 }).lean(),
    Chapter.find({ _id: { $in: docs.map((d) => d.chapter).filter(Boolean) } }, { name: 1 }).lean(),
    Topic.find({ _id: { $in: docs.map((d) => d.topic).filter(Boolean) } }, { name: 1 }).lean(),
    LiveClass.find({ _id: { $in: docs.map((d) => d.liveClass).filter(Boolean) } }, { title: 1, startAt: 1 }).lean(),
    LectureProgress.aggregate<{ _id: Types.ObjectId; n: number }>([{ $match: { lecture: { $in: ids } } }, { $group: { _id: "$lecture", n: { $sum: 1 } } }]),
  ]);
  const name = (list: { _id: Types.ObjectId; name: string }[]) => new Map(list.map((x) => [x._id.toString(), x.name]));
  const [s, ch, t] = [name(subjects), name(chapters), name(topics)];
  const cls = new Map(classes.map((c) => [c._id.toString(), classLabel(c)]));
  const seen = new Map(viewers.map((v) => [v._id.toString(), v.n]));
  return docs.map((d) => {
    const mine = d.uploadedBy.toString() === actor.id;
    return {
      id: d._id.toString(),
      title: d.title,
      description: d.description ?? "",
      subject: s.get(d.subject.toString()) ?? "Subject removed",
      chapter: d.chapter ? (ch.get(d.chapter.toString()) ?? "") : "",
      topic: d.topic ? (t.get(d.topic.toString()) ?? "") : "",
      subjectId: d.subject.toString(),
      chapterId: d.chapter?.toString() ?? "",
      topicId: d.topic?.toString() ?? "",
      liveClassId: d.liveClass?.toString() ?? "",
      liveClass: d.liveClass ? (cls.get(d.liveClass.toString()) ?? "") : "",
      batches: d.batches.map((b) => ({ id: b.toString(), label: labels.get(b.toString()) ?? "Batch removed" })),
      videoName: d.videoName,
      videoSize: d.videoSize,
      durationSec: d.durationSec ?? null,
      isFree: d.isFree ?? false,
      isPublished: d.isPublished ?? true,
      viewers: seen.get(d._id.toString()) ?? 0,
      createdAt: d.createdAt.toISOString(),
      mine,
      canEdit: actor.role === "admin" || mine,
    };
  });
}

const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" });
const classLabel = (c: { title: string; startAt: Date }) => `${c.title} (${dateFmt.format(c.startAt)})`;

/** Teachers see what they uploaded plus everything for their assigned batches; admins see everything. */
async function scopeFilter(actor: Actor): Promise<Record<string, unknown>> {
  if (actor.role === "admin") return {};
  const batches = await TeacherAssignment.distinct("batch", { teacher: actor.id });
  return { $or: [{ uploadedBy: oid(actor.id) }, { batches: { $in: batches } }] };
}

export type LectureFilters = { q?: string; subject?: string; batch?: string; page?: number };

export async function listLecturesForStaff(actor: Actor, f: LectureFilters = {}) {
  await connectDB();
  const page = Math.max(1, Math.floor(f.page ?? 1) || 1);
  const and: Record<string, unknown>[] = [await scopeFilter(actor)];
  if (f.q?.trim()) and.push({ title: { $regex: escapeRe(f.q.trim().slice(0, 100)), $options: "i" } });
  if (f.subject && mongoose.isValidObjectId(f.subject)) and.push({ subject: oid(f.subject) });
  if (f.batch && mongoose.isValidObjectId(f.batch)) and.push({ batches: oid(f.batch) });
  const filter = { $and: and };
  const [docs, total] = await Promise.all([
    Lecture.find(filter).sort({ createdAt: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).lean<LeanLecture[]>(),
    Lecture.countDocuments(filter),
  ]);
  return { rows: await toRows(docs, actor), total, pageSize: PAGE_SIZE };
}

/** One lecture for the edit page. Teachers may only open what they uploaded. */
export async function getLectureForStaff(actor: Actor, id: string): Promise<StaffLectureRow | null> {
  if (!mongoose.isValidObjectId(id)) return null;
  await connectDB();
  const d = await Lecture.findById(id).lean<LeanLecture>();
  if (!d || (actor.role !== "admin" && d.uploadedBy.toString() !== actor.id)) return null;
  return (await toRows([d], actor))[0];
}

async function checkRefs(actor: Actor, input: LectureInput) {
  const batches = [...new Set(input.batches)];
  if ((await Batch.countDocuments({ _id: { $in: batches } })) !== batches.length) throw new FieldError("batches", "A chosen batch no longer exists");
  await assertCourseBatches(batches);
  if (!(await Subject.exists({ _id: input.subjectId }))) throw new FieldError("subjectId", "This subject no longer exists");
  if (input.chapterId && !(await Chapter.exists({ _id: input.chapterId, subject: input.subjectId }))) throw new FieldError("chapterId", "Choose a chapter of this subject");
  if (input.topicId) {
    if (!input.chapterId) throw new FieldError("topicId", "Choose the chapter first");
    if (!(await Topic.exists({ _id: input.topicId, chapter: input.chapterId }))) throw new FieldError("topicId", "Choose a topic of this chapter");
  }
  if (input.liveClassId) {
    const cls = await LiveClass.findById(input.liveClassId, { teacher: 1, batches: 1, status: 1, approval: 1 }).lean();
    if (!cls || cls.status === "cancelled" || cls.approval === "pending" || cls.approval === "declined") throw new FieldError("liveClassId", "Choose a class that took place");
    if (actor.role === "teacher" && !(await teachesClass(actor.id, cls))) throw new FieldError("liveClassId", "Choose one of your own classes");
  }
}

/** A teacher may only publish to batches they're assigned to, for a subject they teach there. */
async function checkScope(actor: Actor, input: LectureInput) {
  if (actor.role === "admin") return;
  if (actor.role !== "teacher") throw new AdminRuleError("Only staff can manage recorded lectures.");
  if (input.batches.length === 0) throw new FieldError("batches", "Choose at least one of your batches");
  const ok = await TeacherAssignment.countDocuments({ teacher: actor.id, batch: { $in: input.batches }, subjects: oid(input.subjectId) });
  if (ok !== new Set(input.batches).size) throw new FieldError("batches", "You can only add lectures to your own batches, for a subject you teach there");
}

async function claimVideo(actor: Actor, key: string) {
  try {
    return await claimUpload(actor.id, key, "lecture");
  } catch (err) {
    if (err instanceof UploadError) throw new FieldError("file", err.message);
    throw err;
  }
}

async function fields(input: LectureInput) {
  const batches = [...new Set(input.batches)].map(oid);
  const courses = await Batch.distinct("course", { _id: { $in: batches } });
  return {
    title: input.title,
    description: input.description,
    batches,
    courses,
    subject: oid(input.subjectId),
    chapter: input.chapterId ? oid(input.chapterId) : null,
    topic: input.topicId ? oid(input.topicId) : null,
    liveClass: input.liveClassId ? oid(input.liveClassId) : null,
    isFree: input.isFree,
    isPublished: input.isPublished,
  };
}

const audit = (actor: Actor, action: string, id: string, meta: Record<string, unknown> = {}) =>
  writeAudit({ actorId: actor.id, actorRole: actor.role, action: `lecture.${action}`, targetType: "lecture", targetId: id, meta });

async function removeQuietly(key: string) {
  try {
    await storage().remove(key);
  } catch (err) {
    console.error(`[lectures] could not delete stored video ${key}`, err);
  }
}

export async function createLecture(input: LectureInput, actor: Actor): Promise<string> {
  await connectDB();
  if (!input.videoKey) throw new FieldError("file", "Choose a video to upload");
  await checkRefs(actor, input);
  await checkScope(actor, input);
  const file = await claimVideo(actor, input.videoKey);
  const doc = await Lecture.create({
    ...(await fields(input)), durationSec: input.durationSec, videoKey: file.key, videoName: file.fileName, videoSize: file.size, uploadedBy: oid(actor.id),
  });
  await audit(actor, "created", doc._id.toString(), { title: input.title, size: file.size });
  return doc._id.toString();
}

async function ownedLecture(actor: Actor, id: string) {
  if (!mongoose.isValidObjectId(id)) throw new NotFoundError("This lecture");
  const l = await Lecture.findById(id, { uploadedBy: 1, videoKey: 1, title: 1 }).lean();
  if (!l) throw new NotFoundError("This lecture");
  if (actor.role !== "admin" && l.uploadedBy.toString() !== actor.id) throw new AdminRuleError("You can only change lectures you uploaded.");
  return l;
}

/** Saves the details; with a new videoKey it also replaces the video (the old file is deleted after the save). */
export async function updateLecture(id: string, input: LectureInput, actor: Actor): Promise<void> {
  await connectDB();
  const before = await ownedLecture(actor, id);
  await checkRefs(actor, input);
  await checkScope(actor, input);
  const set: Record<string, unknown> = await fields(input);
  if (input.videoKey && input.videoKey !== before.videoKey) {
    const file = await claimVideo(actor, input.videoKey);
    Object.assign(set, { videoKey: file.key, videoName: file.fileName, videoSize: file.size, durationSec: input.durationSec });
  }
  await Lecture.updateOne({ _id: id }, { $set: set });
  if (set.videoKey) await removeQuietly(before.videoKey);
  await audit(actor, "updated", id, set.videoKey ? { videoReplaced: true } : {});
}

export async function deleteLecture(id: string, actor: Actor): Promise<void> {
  await connectDB();
  const l = await ownedLecture(actor, id);
  await Lecture.deleteOne({ _id: id });
  await LectureProgress.deleteMany({ lecture: l._id });
  await removeQuietly(l.videoKey);
  await audit(actor, "deleted", id, { title: l.title });
}

/** Form options. Teachers get only their assigned batches, the subjects they teach in them, and their own classes. */
export async function lectureFormOptions(actor: Actor, now = new Date()) {
  await connectDB();
  let batchIds: Types.ObjectId[];
  let subjectFilter: Record<string, unknown> = {};
  const classFilter: Record<string, unknown> = { status: { $ne: "cancelled" }, startAt: { $lte: now, $gte: new Date(now.getTime() - CLASS_LOOKBACK_DAYS * DAY) } };
  if (actor.role === "admin") {
    batchIds = (await Batch.find({}, { _id: 1 }).sort({ startDate: -1 }).lean()).map((b) => b._id);
  } else {
    const rows = await TeacherAssignment.find({ teacher: actor.id }).lean();
    batchIds = rows.map((r) => r.batch);
    subjectFilter = { _id: { $in: rows.flatMap((r) => r.subjects) } };
    const faculty = await facultyIdFor(actor.id);
    classFilter.$or = [{ batches: { $in: batchIds } }, ...(faculty ? [{ teacher: faculty }] : [])];
  }
  const [labels, subjects, classes] = await Promise.all([
    batchLabels(batchIds),
    Subject.find(subjectFilter, { name: 1 }).sort({ name: 1 }).lean(),
    LiveClass.find({ ...classFilter, ...APPROVED_CLASS }, { title: 1, startAt: 1 }).sort({ startAt: -1 }).limit(100).lean(),
  ]);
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
    classes: classes.map((c) => ({ value: c._id.toString(), label: classLabel(c) })),
    canMakeGeneral: actor.role === "admin",
  };
}
export type LectureFormOptions = Awaited<ReturnType<typeof lectureFormOptions>>;
