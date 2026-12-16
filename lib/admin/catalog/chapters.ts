import { z } from "zod";
import { writeAudit } from "@/lib/audit/write-audit";
import { connectDB } from "@/lib/db/connect";
import { Chapter, Subject, Topic } from "@/lib/db/models";
import type { Actor } from "../actor";
import { NotFoundError, rethrowDuplicate } from "../errors";
import { intField, requiredText } from "../form-data";

/** Chapters and topics share one shape: a name and a display order. */
export const chapterSchema = z.object({ name: requiredText("Name", 160), order: intField("Order", 0, 9999, 0) });
export type ChapterInput = z.infer<typeof chapterSchema>;

export type ChapterTree = { id: string; name: string; order: number; topics: { id: string; name: string; order: number }[] }[];

const audit = (actor: Actor, kind: "chapter" | "topic", action: string, id: string, meta: Record<string, unknown> = {}) =>
  writeAudit({ actorId: actor.id, actorRole: actor.role, action: `${kind}.${action}`, targetType: kind, targetId: id, meta });

export async function listChapterTree(subjectId: string): Promise<ChapterTree> {
  await connectDB();
  const chapters = await Chapter.find({ subject: subjectId }).sort({ order: 1, name: 1 }).lean();
  const topics = await Topic.find({ chapter: { $in: chapters.map((c) => c._id) } }).sort({ order: 1, name: 1 }).lean();
  return chapters.map((c) => ({
    id: c._id.toString(),
    name: c.name,
    order: c.order ?? 0,
    topics: topics.filter((t) => t.chapter.toString() === c._id.toString()).map((t) => ({ id: t._id.toString(), name: t.name, order: t.order ?? 0 })),
  }));
}

export async function createChapter(subjectId: string, input: ChapterInput, actor: Actor): Promise<string> {
  await connectDB();
  if (!(await Subject.exists({ _id: subjectId }))) throw new NotFoundError("This subject");
  try {
    const doc = await Chapter.create({ subject: subjectId, ...input });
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
    const doc = await Topic.create({ chapter: chapterId, ...input });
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
