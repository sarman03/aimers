import mongoose, { type Types } from "mongoose";
import { z } from "zod";
import { writeAudit } from "@/lib/audit/write-audit";
import { assertCourseBatches, onlyCourseBatches } from "@/lib/admin/catalog/series-batches";
import { connectDB } from "@/lib/db/connect";
import { Batch, Chapter, CLASS_PLATFORMS, Course, Faculty, LiveClass, Subject, Topic, type LiveClassDoc } from "@/lib/db/models";
import { notifyClassChange } from "@/lib/classes/notify";
import { withdrawClassReminders } from "@/lib/classes/reminders";
import { displayStatus, type DisplayStatus } from "@/lib/classes/status";

export { displayStatus };
import type { Actor } from "../actor";
import { istDateTime, toDateTimeInput } from "../dates";
import { AdminRuleError, FieldError, NotFoundError } from "../errors";
import { checkbox, intField, objectId, optionalText, requiredText } from "../form-data";
import { findClash } from "@/lib/classes/clash";

const MIN = 60_000;
const PAGE_SIZE = 25;
const oid = (id: string) => new mongoose.Types.ObjectId(id);
const optionalId = z.preprocess((v) => (v === "" || v == null ? null : v), objectId.nullable());
const dateTime = z.string({ error: "Choose a date and time" }).regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Choose a date and time");
const futureDateTime = dateTime.refine((v) => istDateTime(v).getTime() > Date.now() - 5 * MIN, "Choose a time in the future");

export const PLATFORM_LABELS: Record<(typeof CLASS_PLATFORMS)[number], string> = {
  google_meet: "Google Meet",
  youtube_live: "YouTube Live",
  zoom: "Zoom",
  other: "Other",
};

const details = z.object({
  title: requiredText("Title", 120),
  batches: z.array(objectId).min(1, "Choose at least one batch"),
  subjectId: objectId,
  chapterId: optionalId,
  topicId: optionalId,
  teacherId: optionalId,
  platform: z.enum(CLASS_PLATFORMS, { error: "Choose a platform" }),
  meetingUrl: z.string({ error: "Paste the meeting link" }).trim().min(1, "Paste the meeting link").max(500).url("Paste the full link, starting with https://"),
  notes: optionalText(1000),
  /** Admin only: keep a class even though it overlaps another of the same batch or teacher. */
  allowClash: checkbox.optional(),
});

const meetCheck = (v: { platform: string; meetingUrl: string }, ctx: z.RefinementCtx) => {
  let url: URL | null = null;
  try {
    url = new URL(v.meetingUrl);
  } catch {
    return;
  }
  if (url.protocol !== "https:") ctx.addIssue({ code: "custom", path: ["meetingUrl"], message: "The link must start with https://" });
  else if (v.platform === "google_meet" && url.hostname !== "meet.google.com") {
    ctx.addIssue({ code: "custom", path: ["meetingUrl"], message: "A Google Meet link looks like https://meet.google.com/abc-defg-hij" });
  }
};

export const classSchema = details
  .extend({ startAt: futureDateTime, durationMin: intField("Duration", 15, 60, 60) })
  .superRefine(meetCheck);
export const classUpdateSchema = details.superRefine(meetCheck);
export const rescheduleSchema = z.object({ startAt: futureDateTime, durationMin: intField("Duration", 15, 60, 60), reason: optionalText(300), allowClash: checkbox.optional() });
export const cancelSchema = z.object({ reason: optionalText(300) });

export type ClassInput = z.infer<typeof classSchema>;
export type ClassUpdateInput = z.infer<typeof classUpdateSchema>;

export type AdminClassRow = {
  id: string; title: string; batches: { id: string; label: string }[]; subject: string; chapter: string; topic: string; teacher: string;
  subjectId: string; chapterId: string; topicId: string; teacherId: string;
  startAt: string; startInput: string; durationMin: number; platform: (typeof CLASS_PLATFORMS)[number]; meetingUrl: string;
  status: string; displayStatus: DisplayStatus; previousStartAt: string[]; notes: string; cancelReason: string;
  attendanceTakenAt: string | null;
  approval: "pending" | "approved" | "declined"; declineReason: string;
  /** The teacher who asked for this class; null for the admin's own classes. */
  requestedBy: string | null;
};

type LeanClass = LiveClassDoc & { _id: Types.ObjectId };

/** "Course: Batch", or just the title for a test series, whose one batch is never shown. */
export async function batchLabels(ids: Types.ObjectId[]): Promise<Map<string, string>> {
  const batches = await Batch.find({ _id: { $in: ids } }, { name: 1, course: 1 }).lean();
  const courses = await Course.find({ _id: { $in: batches.map((b) => b.course) } }, { title: 1, kind: 1 }).lean();
  const c = new Map(courses.map((x) => [x._id.toString(), x]));
  return new Map(batches.map((b) => {
    const course = c.get(b.course.toString());
    return [b._id.toString(), course?.kind === "test_series" ? course.title : `${course?.title ?? "Course"}: ${b.name}`];
  }));
}

async function toRows(docs: LeanClass[]): Promise<AdminClassRow[]> {
  const [labels, subjects, chapters, topics, faculty, makers] = await Promise.all([
    batchLabels(docs.flatMap((d) => d.batches)),
    Subject.find({ _id: { $in: docs.map((d) => d.subject) } }, { name: 1 }).lean(),
    Chapter.find({ _id: { $in: docs.map((d) => d.chapter).filter(Boolean) } }, { name: 1 }).lean(),
    Topic.find({ _id: { $in: docs.map((d) => d.topic).filter(Boolean) } }, { name: 1 }).lean(),
    Faculty.find({ _id: { $in: docs.map((d) => d.teacher).filter(Boolean) } }, { name: 1 }).lean(),
    mongoose.connection.db!.collection("users").find({ _id: { $in: docs.map((d) => d.createdBy).filter(Boolean) as Types.ObjectId[] }, role: "teacher" }, { projection: { name: 1 } }).toArray(),
  ]);
  const teachersWhoAsked = new Map(makers.map((u) => [u._id.toString(), String(u.name ?? "A teacher")]));
  const name = (list: { _id: Types.ObjectId; name: string }[]) => new Map(list.map((x) => [x._id.toString(), x.name]));
  const [s, ch, t, f] = [name(subjects), name(chapters), name(topics), name(faculty)];
  const str = (v: Types.ObjectId | null | undefined) => (v ? v.toString() : "");
  return docs.map((d) => ({
    id: d._id.toString(),
    title: d.title,
    batches: d.batches.map((b) => ({ id: b.toString(), label: labels.get(b.toString()) ?? "Batch removed" })),
    subject: s.get(d.subject.toString()) ?? "Subject removed",
    chapter: d.chapter ? (ch.get(d.chapter.toString()) ?? "") : "",
    topic: d.topic ? (t.get(d.topic.toString()) ?? "") : "",
    teacher: d.teacher ? (f.get(d.teacher.toString()) ?? "") : "",
    subjectId: d.subject.toString(),
    chapterId: str(d.chapter),
    topicId: str(d.topic),
    teacherId: str(d.teacher),
    startAt: d.startAt.toISOString(),
    startInput: toDateTimeInput(d.startAt),
    durationMin: d.durationMin,
    platform: (d.platform ?? "google_meet") as AdminClassRow["platform"],
    meetingUrl: d.meetingUrl,
    status: d.status ?? "scheduled",
    displayStatus: displayStatus(d),
    previousStartAt: (d.previousStartAt ?? []).map((x) => x.toISOString()),
    notes: d.notes ?? "",
    cancelReason: d.cancelReason ?? "",
    attendanceTakenAt: d.attendanceTakenAt?.toISOString() ?? null,
    approval: (d.approval ?? "approved") as AdminClassRow["approval"],
    declineReason: d.declineReason ?? "",
    requestedBy: d.createdBy ? (teachersWhoAsked.get(d.createdBy.toString()) ?? null) : null,
  }));
}

/** Upcoming includes classes in progress. A class is at most 60 minutes, so anything that started over an hour ago is past. */
export async function listClassesAdmin(opts: { when: "upcoming" | "past"; page?: number }) {
  await connectDB();
  const page = Math.max(1, Math.floor(opts.page ?? 1) || 1);
  const cutoff = new Date(Date.now() - 60 * MIN);
  const filter = opts.when === "upcoming" ? { startAt: { $gte: cutoff } } : { startAt: { $lt: cutoff } };
  const [docs, total] = await Promise.all([
    LiveClass.find(filter).sort({ startAt: opts.when === "upcoming" ? 1 : -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).lean<LeanClass[]>(),
    LiveClass.countDocuments(filter),
  ]);
  return { rows: await toRows(docs), total, pageSize: PAGE_SIZE };
}

/** Teachers' class requests that still need a decision and haven't started. */
export async function countPendingClasses(): Promise<number> {
  await connectDB();
  return LiveClass.countDocuments({ approval: "pending", status: { $ne: "cancelled" }, startAt: { $gt: new Date() } });
}

export async function getClassAdmin(id: string): Promise<AdminClassRow | null> {
  if (!mongoose.isValidObjectId(id)) return null;
  await connectDB();
  const d = await LiveClass.findById(id).lean<LeanClass>();
  return d ? (await toRows([d]))[0] : null;
}

export async function checkRefs(input: ClassUpdateInput) {
  if ((await Batch.countDocuments({ _id: { $in: input.batches } })) !== new Set(input.batches).size) throw new FieldError("batches", "A chosen batch no longer exists");
  await assertCourseBatches(input.batches);
  if (!(await Subject.exists({ _id: input.subjectId }))) throw new FieldError("subjectId", "This subject no longer exists");
  if (input.chapterId && !(await Chapter.exists({ _id: input.chapterId, subject: input.subjectId }))) throw new FieldError("chapterId", "Choose a chapter of this subject");
  if (input.topicId) {
    if (!input.chapterId) throw new FieldError("topicId", "Choose the chapter first");
    if (!(await Topic.exists({ _id: input.topicId, chapter: input.chapterId }))) throw new FieldError("topicId", "Choose a topic of this chapter");
  }
  if (input.teacherId && !(await Faculty.exists({ _id: input.teacherId }))) throw new FieldError("teacherId", "This faculty profile no longer exists");
}

export const classToDoc = (input: ClassUpdateInput) => ({
  title: input.title,
  batches: [...new Set(input.batches)].map(oid),
  subject: oid(input.subjectId),
  chapter: input.chapterId ? oid(input.chapterId) : null,
  topic: input.topicId ? oid(input.topicId) : null,
  teacher: input.teacherId ? oid(input.teacherId) : null,
  platform: input.platform,
  meetingUrl: input.meetingUrl,
  notes: input.notes,
});

const audit = (actor: Actor, action: string, id: string, meta: Record<string, unknown> = {}) =>
  writeAudit({ actorId: actor.id, actorRole: actor.role, action: `live_class.${action}`, targetType: "live_class", targetId: id, meta });

/** Refuses a time that overlaps another class of the same batches or teacher, unless the admin keeps it anyway. */
export async function assertNoClash(slot: Parameters<typeof findClash>[0], allowClash: boolean | undefined, actor: Actor): Promise<void> {
  const clash = await findClash(slot);
  if (!clash) return;
  if (actor.role === "admin" && allowClash) return;
  throw new AdminRuleError(actor.role === "admin" ? `${clash} Tick "Schedule anyway" to keep both.` : `${clash} Choose another time.`);
}

export async function createClass(input: ClassInput, actor: Actor): Promise<string> {
  await connectDB();
  await checkRefs(input);
  await assertNoClash({ batches: input.batches.map(oid), startAt: istDateTime(input.startAt), durationMin: input.durationMin, teacher: input.teacherId ? oid(input.teacherId) : null }, input.allowClash, actor);
  const doc = await LiveClass.create({ ...classToDoc(input), startAt: istDateTime(input.startAt), durationMin: input.durationMin, createdBy: oid(actor.id) });
  await audit(actor, "created", doc._id.toString(), { title: input.title, startAt: doc.startAt });
  return doc._id.toString();
}

/** Edits everything except the time. Changing the time goes through rescheduleClass so students are told. */
export async function updateClass(id: string, input: ClassUpdateInput, actor: Actor): Promise<void> {
  await connectDB();
  await checkRefs(input);
  const current = await LiveClass.findById(id, { startAt: 1, durationMin: 1 }).lean();
  if (current) await assertNoClash({ batches: input.batches.map(oid), startAt: current.startAt, durationMin: current.durationMin, teacher: input.teacherId ? oid(input.teacherId) : null, excludeId: id }, input.allowClash, actor);
  const res = await LiveClass.updateOne({ _id: id, status: { $ne: "cancelled" } }, { $set: classToDoc(input) });
  if (res.matchedCount === 0) {
    if (await LiveClass.exists({ _id: id })) throw new AdminRuleError("A cancelled class can't be edited.");
    throw new NotFoundError("This class");
  }
  await audit(actor, "updated", id);
}

export async function rescheduleClass(id: string, input: z.infer<typeof rescheduleSchema>, actor: Actor): Promise<{ emailed: number }> {
  await connectDB();
  const before = await LiveClass.findById(id).lean<LeanClass>();
  if (!before) throw new NotFoundError("This class");
  if (before.status === "cancelled") throw new AdminRuleError("A cancelled class can't be rescheduled. Create a new class instead.");
  const startAt = istDateTime(input.startAt);
  if (startAt.getTime() === before.startAt.getTime() && input.durationMin === before.durationMin) throw new FieldError("startAt", "Choose a different time");
  await assertNoClash({ batches: before.batches, startAt, durationMin: input.durationMin, teacher: before.teacher, excludeId: id }, input.allowClash, actor);
  if (before.approval === "pending") {
    // Students never saw it, so it simply moves.
    await LiveClass.updateOne({ _id: id }, { $set: { startAt, durationMin: input.durationMin } });
    await audit(actor, "rescheduled", id, { from: before.startAt, to: startAt, pending: true });
    return { emailed: 0 };
  }
  const after = await LiveClass.findOneAndUpdate(
    { _id: id, status: { $ne: "cancelled" } },
    { $set: { startAt, durationMin: input.durationMin, status: "rescheduled" }, $push: { previousStartAt: before.startAt } },
    { returnDocument: "after" },
  ).lean<LeanClass>();
  if (!after) throw new AdminRuleError("A cancelled class can't be rescheduled.");
  await withdrawClassReminders(id);
  const r = await notifyClassChange(after, { kind: "rescheduled", oldStartAt: before.startAt, reason: input.reason }, actor.id);
  await audit(actor, "rescheduled", id, { from: before.startAt, to: startAt, reason: input.reason, emailed: r.emailed });
  return r;
}

export async function cancelClass(id: string, input: z.infer<typeof cancelSchema>, actor: Actor): Promise<{ emailed: number }> {
  await connectDB();
  const cls = await LiveClass.findOneAndUpdate(
    { _id: id, status: { $ne: "cancelled" } },
    { $set: { status: "cancelled", cancelReason: input.reason } },
    { returnDocument: "after" },
  ).lean<LeanClass>();
  if (!cls) {
    if (await LiveClass.exists({ _id: id })) throw new AdminRuleError("This class is already cancelled.");
    throw new NotFoundError("This class");
  }
  await withdrawClassReminders(id);
  // Nobody needs telling about a class that is already over.
  const r = cls.startAt.getTime() + cls.durationMin * MIN > Date.now()
    ? await notifyClassChange(cls, { kind: "cancelled", reason: input.reason }, actor.id)
    : { emailed: 0 };
  await audit(actor, "cancelled", id, { reason: input.reason, emailed: r.emailed });
  return r;
}

export async function deleteClass(id: string, actor: Actor): Promise<void> {
  await connectDB();
  const c = await LiveClass.findById(id, { startAt: 1, status: 1 }).lean();
  if (!c) throw new NotFoundError("This class");
  if (c.status !== "cancelled" && c.startAt > new Date()) throw new AdminRuleError("Cancel this class first, so students are told.");
  await LiveClass.deleteOne({ _id: id });
  await withdrawClassReminders(id);
  await audit(actor, "deleted", id);
}

/** Options for the class form: chapters and topics carry their parent so the form can filter them. */
export async function classFormOptions() {
  await connectDB();
  const [batchMap, batches, subjects, chapters, topics, faculty] = await Promise.all([
    Batch.find({}, { _id: 1 }).lean().then((b) => batchLabels(b.map((x) => x._id))),
    Batch.find({}, { _id: 1, startDate: 1 }).sort({ startDate: -1 }).lean(),
    Subject.find({}, { name: 1 }).sort({ name: 1 }).lean(),
    Chapter.find({}, { name: 1, subject: 1, order: 1 }).sort({ order: 1, name: 1 }).lean(),
    Topic.find({}, { name: 1, chapter: 1, order: 1 }).sort({ order: 1, name: 1 }).lean(),
    Faculty.find({}, { name: 1 }).sort({ order: 1, name: 1 }).lean(),
  ]);
  const allowed = new Set((await onlyCourseBatches(batches.map((b) => b._id))).map(String));
  const courseBatches = batches.filter((b) => allowed.has(b._id.toString()));
  return {
    batches: courseBatches.map((b) => ({ value: b._id.toString(), label: batchMap.get(b._id.toString()) ?? "Batch" })),
    subjects: subjects.map((s) => ({ value: s._id.toString(), label: s.name })),
    chapters: chapters.map((c) => ({ value: c._id.toString(), label: c.name, parent: c.subject.toString() })),
    topics: topics.map((t) => ({ value: t._id.toString(), label: t.name, parent: t.chapter.toString() })),
    faculty: faculty.map((f) => ({ value: f._id.toString(), label: f.name })),
  };
}
export type ClassFormOptions = Awaited<ReturnType<typeof classFormOptions>>;
