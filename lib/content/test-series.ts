import { cacheLife, cacheTag } from "next/cache";
import type { Types } from "mongoose";
import { NOT_SERIES } from "@/lib/admin/catalog/series-batches";
import { todayInIndia } from "@/lib/auth/age";
import { connectDB } from "@/lib/db/connect";
import { Batch, Course, ExamCategory, PlanItem, Test, type CourseDoc, type ExamCategoryDoc } from "@/lib/db/models";
import { toSchedule, type SeriesSchedule } from "@/lib/admin/catalog/series-schedule";
import type { TEST_TYPES } from "@/lib/db/models/test";
import { TYPE_GROUPS, typeGroupOf } from "@/lib/exams/type-groups";
import { CACHE_TAGS } from "./cache-tags";
import { listCourses } from "./catalog";

/** A test on the website: what it is, never its questions. */
export type SeriesTest = { id: string; title: string; questions: number; durationMin: number; opensAt: string | null; isFree: boolean };
export type TestSeriesSummary = {
  id: string; title: string; slug: string; description: string; highlights: string[]; validityDays: number; thumbnail: string | null;
  testCount: number;
  /** Tests in the study plan from today on that students can't take yet. 0 when staff have hidden the schedule. */
  plannedCount: number;
  category: { name: string; shortName: string; slug: string };
  /** Courses on the website that give this series too: they and their exam are published. */
  includedIn: { title: string; slug: string }[];
};
export type TestSeriesDetail = TestSeriesSummary & { groups: { title: string; tests: SeriesTest[] }[]; schedule: SeriesSchedule | null };
type SeriesWithTests = TestSeriesDetail & { includedInIds: string[] };

type TestType = (typeof TEST_TYPES)[number];

type PublicTest = {
  _id: Types.ObjectId; title: string; type: TestType; durationMin: number; windowStart: Date | null; isFree: boolean; batches: Types.ObjectId[]; questions: number;
};

async function allTestSeries(): Promise<SeriesWithTests[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAGS.catalog, CACHE_TAGS.schedule);
  await connectDB();
  const cats = await ExamCategory.find({ isPublished: true }).sort({ order: 1, name: 1 }).lean<(ExamCategoryDoc & { _id: Types.ObjectId })[]>();
  const docs = await Course.find({ kind: "test_series", isPublished: true, examCategory: { $in: cats.map((c) => c._id) } })
    .sort({ order: 1, title: 1 })
    .lean<(CourseDoc & { _id: Types.ObjectId })[]>();
  if (docs.length === 0) return [];
  const [batches, courses] = await Promise.all([
    Batch.find({ course: { $in: docs.map((d) => d._id) } }, { course: 1 }).lean(),
    Course.find({ _id: { $in: docs.flatMap((d) => d.includedIn ?? []) }, isPublished: true, examCategory: { $in: cats.map((c) => c._id) }, ...NOT_SERIES }, { title: 1, slug: 1 }).sort({ order: 1, title: 1 }).lean(),
  ]);
  // Counted in the database, so the questions themselves never leave it. A test whose window has ended can't be taken any more.
  const tests = await Test.aggregate<PublicTest>([
    { $match: { status: "published", batches: { $in: batches.map((b) => b._id) }, $or: [{ windowEnd: null }, { windowEnd: { $gt: new Date() } }] } },
    { $sort: { windowStart: 1, createdAt: 1 } },
    {
      $project: {
        title: 1, type: 1, durationMin: 1, windowStart: 1, isFree: 1, batches: 1,
        questions: { $sum: { $map: { input: "$sections", in: { $size: "$$this.questions" } } } },
      },
    },
  ]);
  const planned = await PlanItem.find({ kind: "test", batches: { $in: batches.map((b) => b._id) }, toDay: { $gte: todayInIndia(new Date()) } }, { batches: 1, test: 1 }).lean();
  const rank = new Map(cats.map((c, i) => [c._id.toString(), i]));
  docs.sort((a, b) => rank.get(a.examCategory.toString())! - rank.get(b.examCategory.toString())!);
  return docs.map((d) => {
    const cat = cats[rank.get(d.examCategory.toString())!];
    const batch = batches.find((b) => b.course.equals(d._id));
    const mine = batch ? tests.filter((t) => t.batches.some((b) => b.equals(batch._id))) : [];
    const schedule = toSchedule(d.schedule);
    const ready = new Set(mine.map((t) => t._id.toString()));
    const included = courses.filter((c) => (d.includedIn ?? []).some((i) => i.equals(c._id)));
    return {
      id: d._id.toString(), title: d.title, slug: d.slug, description: d.description ?? "", highlights: [...(d.highlights ?? [])],
      validityDays: d.validityDays ?? 365, thumbnail: d.thumbnail ?? null, testCount: mine.length,
      plannedCount: batch && schedule.isPublic ? planned.filter((p) => p.batches.some((b) => b.equals(batch._id)) && !(p.test && ready.has(p.test.toString()))).length : 0,
      category: { name: cat.name, shortName: cat.shortName, slug: cat.slug },
      includedIn: included.map((c) => ({ title: c.title, slug: c.slug })),
      includedInIds: included.map((c) => c._id.toString()),
      schedule: schedule.isPublic && schedule.images.length > 0 ? schedule : null,
      groups: TYPE_GROUPS.map((g) => ({
        title: g.title,
        tests: mine.filter((t) => typeGroupOf(t.type) === g.key).map((t): SeriesTest => ({
          id: t._id.toString(), title: t.title, questions: t.questions, durationMin: t.durationMin, opensAt: t.windowStart?.toISOString() ?? null, isFree: t.isFree ?? false,
        })),
      })).filter((g) => g.tests.length > 0),
    };
  });
}

const summary = (s: SeriesWithTests): TestSeriesSummary => ({
  id: s.id, title: s.title, slug: s.slug, description: s.description, highlights: s.highlights, validityDays: s.validityDays, thumbnail: s.thumbnail,
  testCount: s.testCount, plannedCount: s.plannedCount,
  category: s.category, includedIn: s.includedIn,
});

/** Published test series, in exam order. `courseId`: only those a course includes. */
export async function listTestSeries(opts: { categorySlug?: string; courseId?: string } = {}): Promise<TestSeriesSummary[]> {
  return (await allTestSeries())
    .filter((s) => (!opts.categorySlug || s.category.slug === opts.categorySlug) && (!opts.courseId || s.includedInIds.includes(opts.courseId)))
    .map(summary);
}

export async function getTestSeries(slug: string): Promise<TestSeriesDetail | null> {
  const s = (await allTestSeries()).find((x) => x.slug === slug);
  return s ? { ...summary(s), groups: s.groups, schedule: s.schedule } : null;
}

/** Everything a visitor can enrol in: the choices at sign-up. */
export type EnrolChoice = { slug: string; title: string; isSeries: boolean };

export async function listEnrolChoices(): Promise<EnrolChoice[]> {
  const [courses, series] = await Promise.all([listCourses(), listTestSeries()]);
  return [
    ...courses.map(({ slug, title }) => ({ slug, title, isSeries: false })),
    ...series.map(({ slug, title }) => ({ slug, title, isSeries: true })),
  ];
}
