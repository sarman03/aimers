import { z } from "zod";
import { writeAudit } from "@/lib/audit/write-audit";
import { connectDB } from "@/lib/db/connect";
import { Course, ExamCategory, Subject } from "@/lib/db/models";
import { slugify } from "@/lib/slug";
import type { Actor } from "../actor";
import { AdminRuleError, FieldError, NotFoundError, rethrowDuplicate } from "../errors";
import { checkbox, intField, optionalSlug, optionalText, requiredText } from "../form-data";

export const examCategorySchema = z.object({
  name: requiredText("Name", 120),
  shortName: requiredText("Short name", 40),
  slug: optionalSlug,
  description: optionalText(2000),
  order: intField("Order", 0, 9999, 0),
  isPublished: checkbox,
});
export type ExamCategoryInput = z.infer<typeof examCategorySchema>;

export type ExamCategoryRow = {
  id: string; name: string; shortName: string; slug: string; description: string; order: number; isPublished: boolean; courseCount: number;
};

function toDoc(input: ExamCategoryInput) {
  const slug = input.slug || slugify(input.name);
  if (!slug) throw new FieldError("slug", "Enter a slug using letters or numbers");
  return { ...input, slug };
}

const audit = (actor: Actor, action: string, id: string, meta: Record<string, unknown> = {}) =>
  writeAudit({ actorId: actor.id, actorRole: actor.role, action: `exam_category.${action}`, targetType: "exam_category", targetId: id, meta });

export async function listExamCategoriesAdmin(): Promise<ExamCategoryRow[]> {
  await connectDB();
  const [rows, counts] = await Promise.all([
    ExamCategory.find().sort({ order: 1, name: 1 }).lean(),
    Course.aggregate<{ _id: unknown; n: number }>([{ $group: { _id: "$examCategory", n: { $sum: 1 } } }]),
  ]);
  const byId = new Map(counts.map((c) => [String(c._id), c.n]));
  return rows.map((r) => ({
    id: r._id.toString(),
    name: r.name,
    shortName: r.shortName,
    slug: r.slug,
    description: r.description ?? "",
    order: r.order ?? 0,
    isPublished: r.isPublished ?? true,
    courseCount: byId.get(r._id.toString()) ?? 0,
  }));
}

export async function getExamCategoryAdmin(id: string): Promise<ExamCategoryRow | null> {
  return (await listExamCategoriesAdmin()).find((r) => r.id === id) ?? null;
}

export async function examCategoryOptions(): Promise<{ value: string; label: string }[]> {
  return (await listExamCategoriesAdmin()).map((c) => ({ value: c.id, label: c.isPublished ? c.name : `${c.name} (hidden)` }));
}

export async function createExamCategory(input: ExamCategoryInput, actor: Actor): Promise<string> {
  await connectDB();
  try {
    const doc = await ExamCategory.create(toDoc(input));
    await audit(actor, "created", doc._id.toString(), { name: doc.name });
    return doc._id.toString();
  } catch (err) {
    rethrowDuplicate(err, "slug", "Another exam category already uses this slug");
  }
}

export async function updateExamCategory(id: string, input: ExamCategoryInput, actor: Actor): Promise<void> {
  await connectDB();
  try {
    const res = await ExamCategory.updateOne({ _id: id }, { $set: toDoc(input) });
    if (res.matchedCount === 0) throw new NotFoundError("This exam category");
  } catch (err) {
    if (err instanceof NotFoundError) throw err;
    rethrowDuplicate(err, "slug", "Another exam category already uses this slug");
  }
  await audit(actor, "updated", id, { name: input.name });
}

export async function deleteExamCategory(id: string, actor: Actor): Promise<void> {
  await connectDB();
  const courses = await Course.countDocuments({ examCategory: id });
  if (courses > 0) {
    throw new AdminRuleError(`This category has ${courses} course${courses === 1 ? "" : "s"}. Move or delete them first, or untick "Published" to hide the category.`);
  }
  const res = await ExamCategory.deleteOne({ _id: id });
  if (res.deletedCount === 0) throw new NotFoundError("This exam category");
  await Subject.updateMany({ examCategories: id }, { $pull: { examCategories: id } });
  await audit(actor, "deleted", id);
}
