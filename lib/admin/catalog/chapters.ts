import mongoose, { type Types } from "mongoose";
import { z } from "zod";
import { writeAudit } from "@/lib/audit/write-audit";
import { connectDB } from "@/lib/db/connect";
import { AuditLog, Chapter, Subject, Topic } from "@/lib/db/models";
import type { Actor } from "../actor";
import { NotFoundError, rethrowDuplicate } from "../errors";
import { intField, requiredText } from "../form-data";

/** Chapters and topics share one shape: a name and a display order. */
export const chapterSchema = z.object({ name: requiredText("Name", 160), order: intField("Order", 0, 9999, 0) });
export type ChapterInput = z.infer<typeof chapterSchema>;

/** Who added a chapter or topic, and when. `by` is null when it isn't known (made before this was recorded). */
export type AddedBy = { by: string | null; byName: string; at: Date };
export type ChapterTree = { id: string; name: string; order: number; added: AddedBy; topics: { id: string; name: string; order: number; added: AddedBy }[] }[];

type Lean = { _id: Types.ObjectId; createdBy?: Types.ObjectId | null; createdAt?: Date };

/** Who added each item: its createdBy, or for older ones the "created" entry in the audit log. */
async function addedBy(kind: "chapter" | "topic", items: Lean[]): Promise<Map<string, AddedBy>> {
  const missing = items.filter((i) => !i.createdBy).map((i) => i._id.toString());
  const logged = missing.length
    ? await AuditLog.find({ action: `${kind}.created`, targetId: { $in: missing } }, { actor: 1, targetId: 1 }).lean()
    : [];
  const fromLog = new Map(logged.map((l) => [l.targetId, l.actor]));
  const ids = items.map((i) => i.createdBy ?? fromLog.get(i._id.toString()) ?? null);
  const people = await mongoose.connection.db!
    .collection("users")
    .find({ _id: { $in: ids.filter((x): x is Types.ObjectId => !!x) } }, { projection: { name: 1, role: 1 } })
    .toArray();
  const names = new Map(people.map((u) => [u._id.toString(), u.role === "admin" ? "the Aimers team" : String(u.name ?? "a teacher")]));
  return new Map(
    items.map((item, n) => {
      const by = ids[n]?.toString() ?? null;
      return [item._id.toString(), { by, byName: (by && names.get(by)) || "the Aimers team", at: item.createdAt ?? new Date(0) }];
    }),
  );
}

/** Who added this chapter or topic (users._id), or null if unknown. */
export async function addedById(kind: "chapter" | "topic", id: string): Promise<string | null> {
  if (!mongoose.isValidObjectId(id)) return null;
  await connectDB();
  const doc = kind === "chapter"
    ? await Chapter.findById(id, { createdBy: 1 }).lean<Lean>()
    : await Topic.findById(id, { createdBy: 1 }).lean<Lean>();
  if (!doc) return null;
  return (await addedBy(kind, [doc])).get(id)?.by ?? null;
}

/** Everyone who added a topic of this chapter (a chapter can be deleted only with its topics). */
export async function topicAdders(chapterId: string): Promise<(string | null)[]> {
  await connectDB();
  const topics = await Topic.find({ chapter: chapterId }, { createdBy: 1 }).lean<Lean[]>();
  const m = await addedBy("topic", topics);
  return topics.map((t) => m.get(t._id.toString())?.by ?? null);
}

const audit = (actor: Actor, kind: "chapter" | "topic", action: string, id: string, meta: Record<string, unknown> = {}) =>
  writeAudit({ actorId: actor.id, actorRole: actor.role, action: `${kind}.${action}`, targetType: kind, targetId: id, meta });

export async function listChapterTree(subjectId: string): Promise<ChapterTree> {
  await connectDB();
  const chapters = await Chapter.find({ subject: subjectId }).sort({ order: 1, name: 1 }).lean();
  const topics = await Topic.find({ chapter: { $in: chapters.map((c) => c._id) } }).sort({ order: 1, name: 1 }).lean();
  const [chapterBy, topicBy] = await Promise.all([addedBy("chapter", chapters), addedBy("topic", topics)]);
  return chapters.map((c) => ({
    id: c._id.toString(),
    name: c.name,
    order: c.order ?? 0,
    added: chapterBy.get(c._id.toString())!,
    topics: topics
      .filter((t) => t.chapter.toString() === c._id.toString())
      .map((t) => ({ id: t._id.toString(), name: t.name, order: t.order ?? 0, added: topicBy.get(t._id.toString())! })),
  }));
}

export async function createChapter(subjectId: string, input: ChapterInput, actor: Actor): Promise<string> {
  await connectDB();
  if (!(await Subject.exists({ _id: subjectId }))) throw new NotFoundError("This subject");
  try {
    const doc = await Chapter.create({ subject: subjectId, ...input, createdBy: new mongoose.Types.ObjectId(actor.id) });
    await audit(actor, "chapter", "created", doc._id.toString(), { name: input.name });
    return doc._id.toString();
  } catch (err) {
    rethrowDuplicate(err, "name", "This subject already has a chapter with this name");
  }
}

export async function updateChapter(id: string, input: ChapterInput, actor: Actor): Promise<void> {
  await connectDB();
  try {
    const res = await Chapter.updateOne({ _id: id }, { $set: input });
    if (res.matchedCount === 0) throw new NotFoundError("This chapter");
  } catch (err) {
    if (err instanceof NotFoundError) throw err;
    rethrowDuplicate(err, "name", "This subject already has a chapter with this name");
  }
  await audit(actor, "chapter", "updated", id, { name: input.name });
}

export async function deleteChapter(id: string, actor: Actor): Promise<void> {
  await connectDB();
  const res = await Chapter.deleteOne({ _id: id });
  if (res.deletedCount === 0) throw new NotFoundError("This chapter");
  const topics = await Topic.deleteMany({ chapter: id });
  await audit(actor, "chapter", "deleted", id, { topics: topics.deletedCount });
}

export async function createTopic(chapterId: string, input: ChapterInput, actor: Actor): Promise<string> {
  await connectDB();
  if (!(await Chapter.exists({ _id: chapterId }))) throw new NotFoundError("This chapter");
  try {
    const doc = await Topic.create({ chapter: chapterId, ...input, createdBy: new mongoose.Types.ObjectId(actor.id) });
    await audit(actor, "topic", "created", doc._id.toString(), { name: input.name });
    return doc._id.toString();
  } catch (err) {
    rethrowDuplicate(err, "name", "This chapter already has a topic with this name");
  }
}

export async function updateTopic(id: string, input: ChapterInput, actor: Actor): Promise<void> {
  await connectDB();
  try {
    const res = await Topic.updateOne({ _id: id }, { $set: input });
    if (res.matchedCount === 0) throw new NotFoundError("This topic");
  } catch (err) {
    if (err instanceof NotFoundError) throw err;
    rethrowDuplicate(err, "name", "This chapter already has a topic with this name");
  }
  await audit(actor, "topic", "updated", id, { name: input.name });
}

export async function deleteTopic(id: string, actor: Actor): Promise<void> {
  await connectDB();
  const res = await Topic.deleteOne({ _id: id });
  if (res.deletedCount === 0) throw new NotFoundError("This topic");
  await audit(actor, "topic", "deleted", id);
}
