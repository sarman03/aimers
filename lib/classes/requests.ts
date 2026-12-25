import mongoose from "mongoose";
import { z } from "zod";
import type { Actor } from "@/lib/admin/actor";
import { assertNoClash, batchLabels, checkRefs, classSchema, type rescheduleSchema } from "@/lib/admin/classes/classes";
import { istDateTime } from "@/lib/admin/dates";
import { AdminRuleError, FieldError, NotFoundError } from "@/lib/admin/errors";
import { optionalText } from "@/lib/admin/form-data";
import { writeAudit } from "@/lib/audit/write-audit";
import { assertCourseBatches, onlyCourseBatches } from "@/lib/admin/catalog/series-batches";
import { connectDB } from "@/lib/db/connect";
import { Chapter, Faculty, LiveClass, Subject, TeacherAssignment, Topic } from "@/lib/db/models";
import { enqueueEmails } from "@/lib/email/queue";
import { alertTeam } from "@/lib/email/team";
import { classDecisionEmail, classRequestAlert } from "@/lib/email/templates";
import { absoluteUrl } from "@/lib/seo";
import { facultyIdFor } from "./access";
import { describeSchedule } from "./repeat";
import { assertApprovable, cancelSeries, createSeries, rescheduleSeries, waitingWith, type LeanClass, type Repeat, type Scope } from "./series";

const oid = (id: string) => new mongoose.Types.ObjectId(id);
const users = () => mongoose.connection.db!.collection("users");

/** A teacher's class: the same form as the admin's, without choosing the teacher or keeping a clash. */
export const teacherClassSchema = classSchema;
export type TeacherClassInput = z.infer<typeof teacherClassSchema>;
export const declineSchema = z.object({ reason: optionalText(300) });

const audit = (actor: Actor, action: string, id: string, meta: Record<string, unknown> = {}) =>
  writeAudit({ actorId: actor.id, actorRole: actor.role, action: `live_class.${action}`, targetType: "live_class", targetId: id, meta });

/** Batches the teacher is assigned to, each with the subjects they teach there, and those subjects' chapters and topics. */
export async function teacherClassOptions(userId: string) {
  await connectDB();
  const assigned = await TeacherAssignment.find({ teacher: userId }).lean();
  const allowed = new Set((await onlyCourseBatches(assigned.map((r) => r.batch))).map(String));
  const rows = assigned.filter((r) => allowed.has(r.batch.toString()));
  const subjectIds = [...new Set(rows.flatMap((r) => r.subjects.map(String)))].map(oid);
  const [labels, subjects, chapters] = await Promise.all([
    batchLabels(rows.map((r) => r.batch)),
    Subject.find({ _id: { $in: subjectIds } }, { name: 1 }).sort({ name: 1 }).lean(),
    Chapter.find({ subject: { $in: subjectIds } }, { name: 1, subject: 1, order: 1 }).sort({ order: 1, name: 1 }).lean(),
  ]);
  const topics = await Topic.find({ chapter: { $in: chapters.map((c) => c._id) } }, { name: 1, chapter: 1, order: 1 }).sort({ order: 1, name: 1 }).lean();
  return {
    batches: rows
      .map((r) => ({ value: r.batch.toString(), label: labels.get(r.batch.toString()) ?? "Batch", subjects: r.subjects.map(String) }))
      .sort((a, b) => a.label.localeCompare(b.label)),
    subjects: subjects.map((s) => ({ value: s._id.toString(), label: s.name })),
    chapters: chapters.map((c) => ({ value: c._id.toString(), label: c.name, parent: c.subject.toString() })),
    topics: topics.map((t) => ({ value: t._id.toString(), label: t.name, parent: t.chapter.toString() })),
  };
}
export type TeacherClassOptions = Awaited<ReturnType<typeof teacherClassOptions>>;

/** What the emails say about a class, or about a set of repeating classes. */
async function summary(cls: LeanClass, all: LeanClass[] = [cls]) {
  const [labels, subject, faculty, maker] = await Promise.all([
    batchLabels(cls.batches),
    Subject.findById(cls.subject, { name: 1 }).lean(),
    cls.teacher ? Faculty.findById(cls.teacher, { name: 1 }).lean() : null,
    cls.createdBy ? users().findOne({ _id: cls.createdBy }, { projection: { name: 1, email: 1 } }) : null,
  ]);
  return {
    teacherName: faculty?.name ?? String(maker?.name ?? "A teacher"),
    teacherEmail: maker?.email ? String(maker.email) : null,
    classTitle: cls.title,
    subject: subject?.name ?? "",
    batches: cls.batches.map((b) => labels.get(b.toString()) ?? "").filter(Boolean).join(", "),
    time: describeSchedule(all.map((c) => c.startAt)),
    durationMin: cls.durationMin,
  };
}

/**
 * A teacher asks for a class: only for their own batches and a subject they teach in each, never overlapping another
 * class of those batches or their own. It waits for the admin, who is emailed. With `repeat`, a whole set, still one
 * request and one email.
 */
export async function requestClasses(input: TeacherClassInput, repeat: Repeat | null, actor: Actor): Promise<{ id: string; count: number; skipped: number }> {
  await connectDB();
  const batches = [...new Set(input.batches)];
  const rows = await TeacherAssignment.find({ teacher: actor.id, batch: { $in: batches.map(oid) } }).lean();
  if (rows.length !== batches.length) throw new FieldError("batches", "Choose only batches you teach");
  await assertCourseBatches(batches);
  if (!rows.every((r) => r.subjects.some((s) => s.toString() === input.subjectId))) throw new FieldError("subjectId", "Choose a subject you teach in every chosen batch");
  const faculty = await facultyIdFor(actor.id);
  await checkRefs({ ...input, teacherId: "" });
  if (repeat) {
    const { classes, skipped } = await createSeries({ ...input, batches, teacherId: null, allowClash: false }, repeat, actor, { teacher: faculty, approval: "pending" });
    const id = classes[0]._id.toString();
    await alertTeam("team_class", classRequestAlert({ ...(await summary(classes[0], classes)), kind: "requested", link: absoluteUrl(`/admin/classes/${id}`) }));
    return { id, count: classes.length, skipped };
  }
  const startAt = istDateTime(input.startAt);
  await assertNoClash({ batches: batches.map(oid), startAt, durationMin: input.durationMin, teacher: faculty }, false, actor);
  const doc = await LiveClass.create({
    title: input.title,
    batches: batches.map(oid),
    subject: oid(input.subjectId),
    chapter: input.chapterId ? oid(input.chapterId) : null,
    topic: input.topicId ? oid(input.topicId) : null,
    teacher: faculty,
    platform: input.platform,
    meetingUrl: input.meetingUrl,
    notes: input.notes,
    startAt,
    durationMin: input.durationMin,
    createdBy: oid(actor.id),
    approval: "pending",
  });
  const id = doc._id.toString();
  await audit(actor, "requested", id, { title: input.title, startAt });
  await alertTeam("team_class", classRequestAlert({ ...(await summary(doc.toObject() as LeanClass)), kind: "requested", link: absoluteUrl(`/admin/classes/${id}`) }));
  return { id, count: 1, skipped: 0 };
}

export const requestClass = async (input: TeacherClassInput, actor: Actor): Promise<string> => (await requestClasses(input, null, actor)).id;

/** A class the teacher asked for themselves. Teachers can change only these. */
export async function ownClass(userId: string, id: string): Promise<LeanClass> {
  if (!mongoose.isValidObjectId(id)) throw new NotFoundError("This class");
  await connectDB();
  const cls = await LiveClass.findOne({ _id: id, createdBy: oid(userId) }).lean<LeanClass>();
  if (!cls) throw new NotFoundError("This class");
  return cls;
}

/** Moves the teacher's own class. Students are told if it was approved, and so is the admin. */
export async function teacherReschedule(id: string, input: z.infer<typeof rescheduleSchema>, actor: Actor, scope: Scope = "one"): Promise<{ emailed: number }> {
  const before = await ownClass(actor.id, id);
  if (before.approval === "declined") throw new AdminRuleError("This class wasn't approved. Ask for a new class instead.");
  const { emailed, changed } = await rescheduleSeries(id, { ...input, allowClash: false }, scope, actor);
  await alertTeam("team_class", classRequestAlert({ ...(await summary(changed[0], changed)), kind: before.approval === "pending" ? "requested" : "rescheduled", reason: input.reason, link: absoluteUrl(`/admin/classes/${id}`) }));
  return { emailed };
}

/** Cancels the teacher's own class (withdraws it, if it was still waiting). Students are told if it was approved. */
export async function teacherCancel(id: string, input: { reason: string }, actor: Actor, scope: Scope = "one"): Promise<{ emailed: number }> {
  const before = await ownClass(actor.id, id);
  const { emailed, changed } = await cancelSeries(id, input, scope, actor);
  if (before.approval !== "pending" && before.approval !== "declined") {
    await alertTeam("team_class", classRequestAlert({ ...(await summary(before, changed)), kind: "cancelled", reason: input.reason, link: absoluteUrl(`/admin/classes/${id}`) }));
  }
  return { emailed };
}

async function tellTeacher(list: LeanClass[], approved: boolean, reason?: string) {
  const s = await summary(list[0], list);
  if (!s.teacherEmail) return;
  await enqueueEmails([{ kind: "class_decision", to: s.teacherEmail, ...classDecisionEmail({ ...s, approved, reason, link: absoluteUrl("/teacher/classes") }) }]).catch((err) =>
    console.error("class decision email could not be queued", err),
  );
}

/** The admin approves a teacher's class, or their whole set of repeating classes: students see it from now on. Clashes are checked again. */
export async function approveClass(id: string, input: { allowClash?: boolean }, actor: Actor): Promise<void> {
  await connectDB();
  const cls = await LiveClass.findOne({ _id: id, approval: "pending", status: { $ne: "cancelled" } }).lean<LeanClass>();
  if (!cls) throw new AdminRuleError("This class isn't waiting for approval any more.");
  const list = await waitingWith(cls);
  if (cls.series && list.length > 0) {
    await assertApprovable(list, input.allowClash, actor);
    const res = await LiveClass.updateMany({ _id: { $in: list.map((c) => c._id) }, approval: "pending" }, { $set: { approval: "approved" } });
    if (res.modifiedCount === 0) throw new AdminRuleError("This class isn't waiting for approval any more.");
    await audit(actor, "approved", id, { classes: res.modifiedCount });
    return tellTeacher(list, true);
  }
  if (cls.startAt <= new Date()) throw new AdminRuleError("This class's start time has passed. Decline it, and the teacher can ask for a new time.");
  await assertNoClash({ batches: cls.batches, startAt: cls.startAt, durationMin: cls.durationMin, teacher: cls.teacher, excludeId: id }, input.allowClash, actor);
  const res = await LiveClass.updateOne({ _id: id, approval: "pending" }, { $set: { approval: "approved" } });
  if (res.modifiedCount !== 1) throw new AdminRuleError("This class isn't waiting for approval any more.");
  await audit(actor, "approved", id);
  await tellTeacher([cls], true);
}

/** The admin declines a teacher's class or whole set: it frees its slot, and the teacher is told why. */
export async function declineClass(id: string, input: z.infer<typeof declineSchema>, actor: Actor): Promise<void> {
  await connectDB();
  const cls = await LiveClass.findOneAndUpdate({ _id: id, approval: "pending" }, { $set: { approval: "declined", declineReason: input.reason } }, { returnDocument: "after" }).lean<LeanClass>();
  if (!cls) throw new AdminRuleError("This class isn't waiting for approval any more.");
  const rest = cls.series ? await waitingWith(cls) : [];
  if (rest.length > 0) await LiveClass.updateMany({ _id: { $in: rest.map((c) => c._id) }, approval: "pending" }, { $set: { approval: "declined", declineReason: input.reason } });
  await audit(actor, "declined", id, { reason: input.reason, classes: rest.length + 1 });
  await tellTeacher([cls, ...rest], false, input.reason);
}
