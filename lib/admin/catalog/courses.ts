import { z } from "zod";
import { writeAudit } from "@/lib/audit/write-audit";
import { connectDB } from "@/lib/db/connect";
import { Batch, Course, ExamCategory } from "@/lib/db/models";
import { deleteImageByUrl } from "@/lib/media/images";
import { slugify } from "@/lib/slug";
import type { Actor } from "../actor";
import { AdminRuleError, FieldError, NotFoundError, rethrowDuplicate } from "../errors";
import { checkbox, intField, linesToList, objectId, objectIdList, optionalInt, optionalSlug, optionalText, requiredText } from "../form-data";
import { toSchedule, type SeriesSchedule } from "./series-schedule";
import { NOT_SERIES } from "./series-batches";
import { parseTopics, syllabusField, type SubjectTopics } from "./syllabus";

export const courseSchema = z
  .object({
    title: requiredText("Title", 160),
    slug: optionalSlug,
    examCategory: objectId,
    description: optionalText(2000),
    highlights: z.preprocess((v) => linesToList(typeof v === "string" ? v : ""), z.array(z.string().max(160)).max(12, "At most 12 highlights")),
    /** Subject id → topics text (see syllabusTexts). Only the chosen subjects' topics are checked and kept. */
    syllabus: z.record(z.string(), z.string()).default({}),
    subjects: objectIdList,
    faculty: objectIdList,
    isFree: checkbox,
    price: intField("Price", 0, 1_000_000, 0),
    mrp: optionalInt("MRP", 0, 1_000_000),
    validityDays: intField("Validity", 1, 3650, 365),
    durationText: optionalText(80),
    order: intField("Order", 0, 9999, 0),
    isPublished: checkbox,
  })
  .superRefine((v, ctx) => {
    for (const id of v.subjects) {
      const { error } = parseTopics(v.syllabus[id] ?? "");
      if (error) ctx.addIssue({ code: "custom", path: [syllabusField(id)], message: error });
    }
    if (!v.isFree && v.price < 1) ctx.addIssue({ code: "custom", path: ["price"], message: "Enter a price, or tick Free course" });
    if (v.mrp !== null && v.mrp < v.price) ctx.addIssue({ code: "custom", path: ["mrp"], message: "MRP must be at least the price" });
  })
  .transform((v) => ({
    ...v,
    price: v.isFree ? 0 : v.price,
    mrp: v.isFree ? null : v.mrp,
    syllabus: v.subjects.map((subject) => ({ subject, items: parseTopics(v.syllabus[subject] ?? "").items })).filter((s) => s.items.length > 0),
  }));
export type CourseInput = z.infer<typeof courseSchema>;

export type CourseRow = {
  id: string; title: string; slug: string; examCategoryId: string; examCategoryName: string; description: string;
  highlights: string[]; syllabus: SubjectTopics[]; subjectIds: string[]; facultyIds: string[]; thumbnail: string | null;
  price: number; mrp: number | null; validityDays: number; durationText: string; order: number; isPublished: boolean; isFree: boolean; batchCount: number;
  schedule: SeriesSchedule;
};

const DUPLICATE = "Another course already uses this slug";

const audit = (actor: Actor, action: string, id: string, meta: Record<string, unknown> = {}) =>
  writeAudit({ actorId: actor.id, actorRole: actor.role, action: `course.${action}`, targetType: "course", targetId: id, meta });

async function toDoc(input: CourseInput, thumbnail: string | null) {
  const slug = input.slug || slugify(input.title);
  if (!slug) throw new FieldError("slug", "Enter a slug using letters or numbers");
  if (!(await ExamCategory.exists({ _id: input.examCategory }))) throw new FieldError("examCategory", "Choose an exam category");
  return { ...input, slug, thumbnail };
}

export async function listCoursesAdmin(): Promise<CourseRow[]> {
  await connectDB();
  const [courses, cats, batches] = await Promise.all([
    Course.find(NOT_SERIES).sort({ order: 1, title: 1 }).lean(),
    ExamCategory.find({}, { name: 1, order: 1 }).lean(),
    Batch.aggregate<{ _id: unknown; n: number }>([{ $group: { _id: "$course", n: { $sum: 1 } } }]),
  ]);
  const catName = new Map(cats.map((c) => [c._id.toString(), c.name]));
  const batchCount = new Map(batches.map((b) => [String(b._id), b.n]));
  return courses.map((c) => ({
    id: c._id.toString(),
    title: c.title,
    slug: c.slug,
    examCategoryId: c.examCategory.toString(),
    examCategoryName: catName.get(c.examCategory.toString()) ?? "—",
    description: c.description ?? "",
    highlights: [...(c.highlights ?? [])],
    syllabus: (c.syllabus ?? []).map((s) => ({ subjectId: String(s.subject), items: [...(s.items ?? [])] })),
    subjectIds: (c.subjects ?? []).map(String),
    facultyIds: (c.faculty ?? []).map(String),
    thumbnail: c.thumbnail ?? null,
    price: c.price,
    mrp: c.mrp ?? null,
    validityDays: c.validityDays ?? 365,
    durationText: c.durationText ?? "",
    order: c.order ?? 0,
    isPublished: c.isPublished ?? true,
    isFree: c.isFree ?? false,
    batchCount: batchCount.get(c._id.toString()) ?? 0,
    schedule: toSchedule(c.schedule),
  }));
}

export async function getCourseAdmin(id: string): Promise<CourseRow | null> {
  return (await listCoursesAdmin()).find((c) => c.id === id) ?? null;
}

export async function createCourse(input: CourseInput, thumbnail: string | null, actor: Actor): Promise<string> {
  await connectDB();
  const doc = await toDoc(input, thumbnail);
  try {
    const created = await Course.create(doc);
    await audit(actor, "created", created._id.toString(), { title: input.title, price: doc.price });
    return created._id.toString();
  } catch (err) {
    rethrowDuplicate(err, "slug", DUPLICATE);
  }
}

export async function updateCourse(id: string, input: CourseInput, thumbnail: string | null, actor: Actor): Promise<void> {
  await connectDB();
  const doc = await toDoc(input, thumbnail);
  try {
    const before = await Course.findOneAndUpdate({ _id: id, ...NOT_SERIES }, { $set: doc }, { projection: { price: 1, isPublished: 1 } }).lean();
    if (!before) throw new NotFoundError("This course");
    await audit(actor, "updated", id, { title: input.title, price: { from: before.price, to: doc.price }, isPublished: { from: before.isPublished, to: doc.isPublished } });
  } catch (err) {
    if (err instanceof NotFoundError) throw err;
    rethrowDuplicate(err, "slug", DUPLICATE);
  }
}

/** Step 4 must also refuse when enrolments or payments exist. */
export async function deleteCourse(id: string, actor: Actor): Promise<void> {
  await connectDB();
  const batches = await Batch.countDocuments({ course: id });
  if (batches > 0) throw new AdminRuleError(`This course has ${batches} batch${batches === 1 ? "" : "es"}. Delete them first, or untick "Published" to hide the course.`);
  const doc = await Course.findOneAndDelete({ _id: id, ...NOT_SERIES }).lean();
  if (!doc) throw new NotFoundError("This course");
  await Course.updateMany({ includedIn: id }, { $pull: { includedIn: id } });
  await Promise.all([doc.thumbnail, ...(doc.schedule?.images ?? [])].map(deleteImageByUrl));
  await audit(actor, "deleted", id, { title: doc.title });
}
