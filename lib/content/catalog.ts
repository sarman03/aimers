import { cacheLife, cacheTag } from "next/cache";
import type { Types } from "mongoose";
import { NOT_SERIES } from "@/lib/admin/catalog/series-batches";
import { toSchedule } from "@/lib/admin/catalog/series-schedule";
import { connectDB } from "@/lib/db/connect";
import { Batch, Course, ExamCategory, Faculty, Subject, type CourseDoc, type ExamCategoryDoc, type FacultyDoc } from "@/lib/db/models";
import { CACHE_TAGS } from "./cache-tags";
import { toFacultySummary } from "./people";
import type { CourseDetail, CourseSummary, ExamCategorySummary } from "./types";

type Lean<T> = T & { _id: Types.ObjectId };

function toCategorySummary(c: Lean<ExamCategoryDoc>): ExamCategorySummary {
  return { id: c._id.toString(), name: c.name, shortName: c.shortName, slug: c.slug, description: c.description ?? "" };
}

function toCourseSummary(c: Lean<CourseDoc>, cat: Lean<ExamCategoryDoc>): CourseSummary {
  return {
    id: c._id.toString(),
    title: c.title,
    slug: c.slug,
    category: { name: cat.name, shortName: cat.shortName, slug: cat.slug },
    description: c.description ?? "",
    price: c.price,
    mrp: c.mrp ?? null,
    validityDays: c.validityDays ?? 365,
    durationText: c.durationText ?? "",
    thumbnail: c.thumbnail ?? null,
    isFree: c.isFree ?? false,
  };
}

async function publishedCategories(): Promise<Lean<ExamCategoryDoc>[]> {
  await connectDB();
  return ExamCategory.find({ isPublished: true }).sort({ order: 1, name: 1 }).lean<Lean<ExamCategoryDoc>[]>();
}

export async function listExamCategories(): Promise<ExamCategorySummary[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAGS.catalog);
  return (await publishedCategories()).map(toCategorySummary);
}

export async function getExamCategory(slug: string): Promise<ExamCategorySummary | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAGS.catalog);
  await connectDB();
  const c = await ExamCategory.findOne({ slug, isPublished: true }).lean<Lean<ExamCategoryDoc>>();
  return c ? toCategorySummary(c) : null;
}

export async function listCourses(opts: { categorySlug?: string } = {}): Promise<CourseSummary[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAGS.catalog);
  const cats = await publishedCategories();
  const scoped = opts.categorySlug ? cats.filter((c) => c.slug === opts.categorySlug) : cats;
  if (scoped.length === 0) return [];
  const byId = new Map(scoped.map((c) => [c._id.toString(), c]));
  const categoryRank = new Map(scoped.map((c, i) => [c._id.toString(), i]));
  const courses = await Course.find({ isPublished: true, ...NOT_SERIES, examCategory: { $in: scoped.map((c) => c._id) } })
    .sort({ order: 1, title: 1 })
    .lean<Lean<CourseDoc>[]>();
  // Group by exam category order (PAU CET first), keeping each category's own course order.
  courses.sort((a, b) => categoryRank.get(a.examCategory.toString())! - categoryRank.get(b.examCategory.toString())!);
  return courses.map((c) => toCourseSummary(c, byId.get(c.examCategory.toString())!));
}

export async function getCourse(slug: string): Promise<CourseDetail | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAGS.catalog, CACHE_TAGS.people);
  await connectDB();
  const c = await Course.findOne({ slug, isPublished: true, ...NOT_SERIES }).lean<Lean<CourseDoc>>();
  if (!c) return null;
  const cat = await ExamCategory.findOne({ _id: c.examCategory, isPublished: true }).lean<Lean<ExamCategoryDoc>>();
  if (!cat) return null;

  const [subjects, faculty, batches] = await Promise.all([
    Subject.find({ _id: { $in: c.subjects ?? [] } }).sort({ name: 1 }).lean(),
    Faculty.find({ _id: { $in: c.faculty ?? [] }, isPublished: true }).sort({ order: 1, name: 1 }).lean<Lean<FacultyDoc>[]>(),
    Batch.find({ course: c._id, isOpenForEnrolment: true }).sort({ startDate: 1 }).lean(),
  ]);

  const schedule = toSchedule(c.schedule);
  const topics = new Map((c.syllabus ?? []).map((s) => [String(s.subject), [...(s.items ?? [])]]));
  return {
    ...toCourseSummary(c, cat),
    highlights: [...(c.highlights ?? [])],
    syllabus: subjects.map((s) => ({ title: s.name, items: topics.get(s._id.toString()) ?? [] })).filter((s) => s.items.length > 0),
    subjects: subjects.map((s) => s.name),
    faculty: faculty.map((f) => toFacultySummary(f)),
    schedulePictures: schedule.isPublic && schedule.images.length > 0 ? schedule : null,
    openBatches: batches.map((b) => ({
      id: b._id.toString(),
      name: b.name,
      startDate: b.startDate.toISOString(),
      endDate: b.endDate ? b.endDate.toISOString() : null,
    })),
  };
}
