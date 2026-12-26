import type { Types } from "mongoose";
import { z } from "zod";
import { writeAudit } from "@/lib/audit/write-audit";
import { dropPlanBatches } from "@/lib/plan/plan";
import { connectDB } from "@/lib/db/connect";
import { Batch, Course, Enrolment, ExamCategory, Payment, TeacherAssignment, Test } from "@/lib/db/models";
import { studentIdsForTestBatches } from "@/lib/exams/access";
import { deleteImageByUrl } from "@/lib/media/images";
import { slugify } from "@/lib/slug";
import type { Actor } from "../actor";
import { AdminRuleError, FieldError, NotFoundError, rethrowDuplicate } from "../errors";
import { checkbox, intField, linesToList, objectId, objectIdList, optionalSlug, optionalText, requiredText } from "../form-data";
import { NOT_SERIES } from "./series-batches";
import { toSchedule, type SeriesSchedule } from "./series-schedule";

export const testSeriesSchema = z.object({
  title: requiredText("Title", 160),
  slug: optionalSlug,
  examCategory: objectId,
  description: optionalText(2000),
  highlights: z.preprocess((v) => linesToList(typeof v === "string" ? v : ""), z.array(z.string().max(160)).max(12, "At most 12 points")),
  includedIn: objectIdList,
  price: intField("Fee", 0, 1_000_000, 0),
  validityDays: intField("Access length", 1, 3650, 365),
  order: intField("Order", 0, 9999, 0),
  isPublished: checkbox,
});
export type TestSeriesInput = z.infer<typeof testSeriesSchema>;

export type TestSeriesRow = {
  id: string; batchId: string; title: string; slug: string; examCategoryId: string; examCategoryName: string; description: string; highlights: string[]; thumbnail: string | null;
  includedIn: { id: string; title: string }[]; price: number; validityDays: number; order: number; isPublished: boolean; schedule: SeriesSchedule;
  /** Published tests, drafts, and students who can take the tests now (through the series or a course). */
  published: number; drafts: number; students: number;
};

const BATCH_NAME = "Test series";
const DUPLICATE = "Another course or test series already uses this web address";

const audit = (actor: Actor, action: string, id: string, meta: Record<string, unknown> = {}) =>
  writeAudit({ actorId: actor.id, actorRole: actor.role, action: `test_series.${action}`, targetType: "course", targetId: id, meta });

async function toDoc(input: TestSeriesInput) {
  const slug = input.slug || slugify(input.title);
  if (!slug) throw new FieldError("slug", "Enter a web address using letters or numbers");
  if (!(await ExamCategory.exists({ _id: input.examCategory }))) throw new FieldError("examCategory", "Choose an exam category");
  const includedIn = [...new Set(input.includedIn)];
  if ((await Course.countDocuments({ _id: { $in: includedIn }, ...NOT_SERIES })) !== includedIn.length) throw new FieldError("includedIn", "A chosen course no longer exists. Reload the page");
  return { ...input, includedIn, slug };
}

async function toRows(filter: Record<string, unknown>): Promise<TestSeriesRow[]> {
  const docs = await Course.find({ ...filter, kind: "test_series" }).sort({ order: 1, title: 1 }).lean();
  const [batches, cats, courses] = await Promise.all([
    Batch.find({ course: { $in: docs.map((d) => d._id) } }, { course: 1 }).lean(),
    ExamCategory.find({}, { name: 1 }).lean(),
    Course.find({ _id: { $in: docs.flatMap((d) => d.includedIn ?? []) } }, { title: 1 }).lean(),
  ]);
  const catName = new Map(cats.map((c) => [c._id.toString(), c.name]));
  const title = new Map(courses.map((c) => [c._id.toString(), c.title]));
  const rows = await Promise.all(docs.map(async (d): Promise<TestSeriesRow | null> => {
    const batch = batches.find((b) => b.course.equals(d._id));
    if (!batch) return null; // never happens: createTestSeries makes both or neither
    const [published, drafts, students] = await Promise.all([
      Test.countDocuments({ batches: batch._id, status: "published" }),
      Test.countDocuments({ batches: batch._id, status: "draft" }),
      studentIdsForTestBatches([batch._id]),
    ]);
    return {
      id: d._id.toString(), batchId: batch._id.toString(), title: d.title, slug: d.slug,
      examCategoryId: d.examCategory.toString(), examCategoryName: catName.get(d.examCategory.toString()) ?? "—",
      description: d.description ?? "", highlights: [...(d.highlights ?? [])], thumbnail: d.thumbnail ?? null,
      includedIn: (d.includedIn ?? []).map((c) => ({ id: c.toString(), title: title.get(c.toString()) ?? "Course removed" })),
      price: d.price, validityDays: d.validityDays ?? 365, order: d.order ?? 0, isPublished: d.isPublished ?? true, schedule: toSchedule(d.schedule),
      published, drafts, students: students.length,
    };
  }));
  return rows.filter((r) => r !== null);
}

export async function listTestSeriesAdmin(): Promise<TestSeriesRow[]> {
  await connectDB();
  return toRows({});
}

export async function getTestSeriesAdmin(id: string): Promise<TestSeriesRow | null> {
  if (!/^[a-f0-9]{24}$/.test(id)) return null;
  await connectDB();
  return (await toRows({ _id: id }))[0] ?? null;
}

/** Admins see every series; teachers only those they are assigned to. */
export async function listTestSeriesForStaff(actor: Actor): Promise<TestSeriesRow[]> {
  if (actor.role === "admin") return listTestSeriesAdmin();
  await connectDB();
  const batches = await TeacherAssignment.distinct("batch", { teacher: actor.id });
  return toRows({ _id: { $in: await Batch.distinct("course", { _id: { $in: batches } }) } });
}

/** Courses a series can be included in. */
export async function seriesCourseOptions(): Promise<{ value: string; label: string }[]> {
  await connectDB();
  return (await Course.find(NOT_SERIES, { title: 1 }).sort({ order: 1, title: 1 }).lean()).map((c) => ({ value: c._id.toString(), label: c.title }));
}

/** Makes the series with the one batch that its tests, students and teachers point at. */
export async function createTestSeries(input: TestSeriesInput, actor: Actor, thumbnail: string | null = null): Promise<string> {
  await connectDB();
  const doc = await toDoc(input);
  let id: Types.ObjectId;
  try {
    id = (await Course.create({ ...doc, thumbnail, kind: "test_series" }))._id;
  } catch (err) {
    rethrowDuplicate(err, "slug", DUPLICATE);
  }
  try {
    await Batch.create({ course: id, name: BATCH_NAME, startDate: new Date(), isOpenForEnrolment: true });
  } catch (err) {
    await Course.deleteOne({ _id: id });
    throw err;
  }
  await audit(actor, "created", id.toString(), { title: input.title });
  return id.toString();
}

/** Without `thumbnail` the banner stays as it is; null removes it. */
export async function updateTestSeries(id: string, input: TestSeriesInput, actor: Actor, thumbnail?: string | null): Promise<void> {
  await connectDB();
  const doc = await toDoc(input);
  let matched = 0;
  try {
    matched = (await Course.updateOne({ _id: id, kind: "test_series" }, { $set: { ...doc, ...(thumbnail !== undefined && { thumbnail }) } })).matchedCount;
  } catch (err) {
    rethrowDuplicate(err, "slug", DUPLICATE);
  }
  if (matched === 0) throw new NotFoundError("This test series");
  await audit(actor, "updated", id, { title: input.title, isPublished: doc.isPublished, includedIn: doc.includedIn });
}

/** Refused once anything depends on it: students (past ones too), payments or tests. Hiding it is always possible. */
export async function deleteTestSeries(id: string, actor: Actor): Promise<void> {
  await connectDB();
  const series = await Course.findOne({ _id: id, kind: "test_series" }, { title: 1, schedule: 1, thumbnail: 1 }).lean();
  if (!series) throw new NotFoundError("This test series");
  const batches = (await Batch.find({ course: series._id }, { _id: 1 }).lean()).map((b) => b._id);
  const [students, payments, tests] = await Promise.all([
    Enrolment.exists({ batch: { $in: batches } }),
    Payment.exists({ $or: [{ batch: { $in: batches } }, { "alsoUnlocks.batch": { $in: batches } }] }),
    Test.exists({ batches: { $in: batches } }),
  ]);
  const has = [students && "students", payments && "payments", tests && "tests"].filter(Boolean).join(" and ");
  if (has) throw new AdminRuleError(`This test series has ${has}, so it can't be deleted. Untick "Published" to hide it instead.`);
  await TeacherAssignment.deleteMany({ batch: { $in: batches } });
  await Batch.deleteMany({ _id: { $in: batches } });
  await dropPlanBatches(batches);
  await Course.deleteOne({ _id: series._id });
  await Promise.all([series.thumbnail, ...(series.schedule?.images ?? [])].map(deleteImageByUrl));
  await audit(actor, "deleted", id, { title: series.title });
}
