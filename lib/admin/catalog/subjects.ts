import { z } from "zod";
import { writeAudit } from "@/lib/audit/write-audit";
import { connectDB } from "@/lib/db/connect";
import { Chapter, Course, ExamCategory, PlanItem, Subject, Topic } from "@/lib/db/models";
import type { Actor } from "../actor";
import { AdminRuleError, NotFoundError, rethrowDuplicate } from "../errors";
import { objectIdList, requiredText } from "../form-data";

export const subjectSchema = z.object({ name: requiredText("Name", 120), examCategories: objectIdList });
export type SubjectInput = z.infer<typeof subjectSchema>;

export type SubjectRow = { id: string; name: string; examCategoryIds: string[]; examCategoryNames: string[]; chapterCount: number; courseCount: number };

const audit = (actor: Actor, action: string, id: string, meta: Record<string, unknown> = {}) =>
  writeAudit({ actorId: actor.id, actorRole: actor.role, action: `subject.${action}`, targetType: "subject", targetId: id, meta });

const DUPLICATE = "A subject with this name already exists";

export async function listSubjectsAdmin(): Promise<SubjectRow[]> {
  await connectDB();
  const [subjects, cats, chapters, courses] = await Promise.all([
    Subject.find().sort({ name: 1 }).lean(),
    ExamCategory.find({}, { name: 1 }).lean(),
    Chapter.aggregate<{ _id: unknown; n: number }>([{ $group: { _id: "$subject", n: { $sum: 1 } } }]),
    Course.aggregate<{ _id: unknown; n: number }>([{ $unwind: "$subjects" }, { $group: { _id: "$subjects", n: { $sum: 1 } } }]),
  ]);
  const catName = new Map(cats.map((c) => [c._id.toString(), c.name]));
  const chapterCount = new Map(chapters.map((c) => [String(c._id), c.n]));
  const courseCount = new Map(courses.map((c) => [String(c._id), c.n]));
  return subjects.map((s) => {
    const ids = (s.examCategories ?? []).map(String).filter((id) => catName.has(id));
    return {
      id: s._id.toString(),
      name: s.name,
      examCategoryIds: ids,
      examCategoryNames: ids.map((id) => catName.get(id)!),
      chapterCount: chapterCount.get(s._id.toString()) ?? 0,
      courseCount: courseCount.get(s._id.toString()) ?? 0,
    };
  });
}

export async function getSubjectAdmin(id: string): Promise<SubjectRow | null> {
  return (await listSubjectsAdmin()).find((s) => s.id === id) ?? null;
}

export async function subjectOptions(): Promise<{ value: string; label: string }[]> {
  await connectDB();
  return (await Subject.find({}, { name: 1 }).sort({ name: 1 }).lean()).map((s) => ({ value: s._id.toString(), label: s.name }));
}

export async function createSubject(input: SubjectInput, actor: Actor): Promise<string> {
  await connectDB();
  try {
    const doc = await Subject.create(input);
    await audit(actor, "created", doc._id.toString(), { name: input.name });
    return doc._id.toString();
  } catch (err) {
    rethrowDuplicate(err, "name", DUPLICATE);
  }
}

export async function updateSubject(id: string, input: SubjectInput, actor: Actor): Promise<void> {
  await connectDB();
  try {
    const res = await Subject.updateOne({ _id: id }, { $set: input });
    if (res.matchedCount === 0) throw new NotFoundError("This subject");
  } catch (err) {
    if (err instanceof NotFoundError) throw err;
    rethrowDuplicate(err, "name", DUPLICATE);
  }
  await audit(actor, "updated", id, { name: input.name });
}

/** Deletes the subject with its chapters and topics. Later steps (question bank, materials) must add their own checks here. */
export async function deleteSubject(id: string, actor: Actor): Promise<void> {
  await connectDB();
  const courses = await Course.countDocuments({ subjects: id });
  if (courses > 0) throw new AdminRuleError(`This subject is used by ${courses} course${courses === 1 ? "" : "s"}. Remove it from them first.`);
  const planned = await PlanItem.countDocuments({ subject: id });
  if (planned > 0) throw new AdminRuleError(`This subject has ${planned} ${planned === 1 ? "entry" : "entries"} in the study plan. Remove ${planned === 1 ? "it" : "them"} first.`);
  const res = await Subject.deleteOne({ _id: id });
  if (res.deletedCount === 0) throw new NotFoundError("This subject");
  const chapterIds = (await Chapter.find({ subject: id }, { _id: 1 }).lean()).map((c) => c._id);
  await Topic.deleteMany({ chapter: { $in: chapterIds } });
  await Chapter.deleteMany({ subject: id });
  await audit(actor, "deleted", id, { chapters: chapterIds.length });
}
