import { cacheLife, cacheTag } from "next/cache";
import type { Types } from "mongoose";
import { toDateInput } from "@/lib/admin/dates";
import { todayInIndia } from "@/lib/auth/age";
import { connectDB } from "@/lib/db/connect";
import { APPROVED_CLASS, Batch, Course, Faculty, LiveClass, Subject, Test } from "@/lib/db/models";
import { TEST_TYPE_LABELS } from "@/lib/exams/labels";
import { formatTime } from "@/lib/format";
import { ALL_SUBJECTS, PLAN_LABELS, type PlanKind } from "@/lib/plan/labels";
import { findPlan } from "@/lib/plan/plan";
import { CACHE_TAGS } from "./cache-tags";

/** One line of a schedule. Never carries a meeting link, a class note or an id. */
export type ScheduleEntry = {
  /** "class" is one live class with a time. The others are days in the study plan; "test" is either. */
  kind: "class" | PlanKind;
  /** First and last day, "YYYY-MM-DD" in India. The same for anything on one day. */
  day: string; toDay: string;
  /** "" when there is none: planned tests get theirs later, and the rest of the plan has only days. */
  time: string;
  title: string;
  /** The kind of test, or what the study plan calls it. A live class has its subject only. */
  label: string;
  subject: string;
  /** The chapters it belongs to in the study plan; null when it isn't part of the plan. */
  unit: string | null;
  syllabus: string;
  teacher: string;
  /** Only when the course has several open batches, so visitors can tell them apart. */
  batch: string;
};
export type PublicSchedule = {
  entries: ScheduleEntry[];
  /** Every subject in the order it was created, which fixes its colour (components/features/calendar/style.ts). */
  subjects: string[];
  /** The day this was worked out. */
  asOf: string;
};

type Named = { _id: Types.ObjectId; name: string };

/**
 * Approved classes that aren't cancelled, published tests with an opening date, and the study plan. A planned test
 * whose real test is published shows that test's title and time in its place.
 */
async function scheduleOf(classBatches: Types.ObjectId[], testBatches: Types.ObjectId[], batches: Named[] = []): Promise<PublicSchedule> {
  const [classes, dated, plan, subjects] = await Promise.all([
    LiveClass.find({ ...APPROVED_CLASS, batches: { $in: classBatches }, status: { $ne: "cancelled" } }, { title: 1, subject: 1, teacher: 1, startAt: 1, batches: 1 }).lean(),
    Test.find({ status: "published", batches: { $in: testBatches }, windowStart: { $ne: null } }, { title: 1, type: 1, windowStart: 1, batches: 1 }).lean(),
    findPlan({ $or: [{ kind: "test", batches: { $in: testBatches } }, { kind: { $ne: "test" }, batches: { $in: classBatches } }] }),
    Subject.find({}, { name: 1 }).sort({ _id: 1 }).lean(),
  ]);
  const [faculty, made] = await Promise.all([
    Faculty.find({ _id: { $in: classes.flatMap((c) => c.teacher ?? []) }, isPublished: true }, { name: 1 }).lean(), // only teachers the website already names
    Test.find({ _id: { $in: plan.flatMap((p) => p.test ?? []) }, status: { $ne: "draft" } }, { title: 1, type: 1, windowStart: 1, batches: 1 }).lean(),
  ]);
  const subject = new Map(subjects.map((s) => [s._id.toString(), s.name]));
  const teacher = new Map(faculty.map((f) => [f._id.toString(), f.name]));
  const realOf = new Map(made.map((t) => [t._id.toString(), t]));
  const theirs = new Set(testBatches.map(String));
  const batchNames = (of: Types.ObjectId[]) => (batches.length < 2 ? "" : batches.filter((b) => of.some((x) => x.equals(b._id))).map((b) => b.name).join(", "));
  const at = (d: Date) => ({ day: toDateInput(d), toDay: toDateInput(d), time: formatTime(d.toISOString()) });
  const inPlan = new Set<string>();

  const rows: (ScheduleEntry & { at: number })[] = plan.flatMap((p) => {
    const t = p.test ? realOf.get(p.test.toString()) : undefined;
    const base = { unit: p.unit ?? "", syllabus: p.syllabus ?? "", subject: p.subject ? subject.get(p.subject.toString()) ?? "" : ALL_SUBJECTS, teacher: "", batch: batchNames(p.batches) };
    if (!t) return [{ ...base, kind: p.kind, day: p.fromDay, toDay: p.toDay, time: "", title: p.title, label: PLAN_LABELS[p.kind], at: 0 }];
    if (!t.batches.some((b) => theirs.has(b.toString()))) return []; // given to someone else in the end
    inPlan.add(t._id.toString());
    const when = t.windowStart ? { ...at(t.windowStart), at: t.windowStart.getTime() } : { day: p.fromDay, toDay: p.toDay, time: "Any time", at: 0 };
    return [{ ...base, kind: "test" as const, title: t.title, label: TEST_TYPE_LABELS[t.type], ...when }];
  });
  const plain = { unit: null, syllabus: "" };
  for (const c of classes) {
    rows.push({ ...plain, kind: "class", ...at(c.startAt), title: c.title, label: "", subject: subject.get(c.subject.toString()) ?? "", teacher: teacher.get(c.teacher?.toString() ?? "") ?? "", batch: batchNames(c.batches), at: c.startAt.getTime() });
  }
  for (const t of dated) {
    if (!inPlan.has(t._id.toString())) rows.push({ ...plain, kind: "test", ...at(t.windowStart!), title: t.title, label: TEST_TYPE_LABELS[t.type], subject: "", teacher: "", batch: batchNames(t.batches), at: t.windowStart!.getTime() });
  }
  rows.sort((a, b) => a.day.localeCompare(b.day) || a.at - b.at);
  return { asOf: todayInIndia(new Date()), subjects: subjects.map((s) => s.name), entries: rows.map(({ at: _, ...r }) => r) };
}

/** The batches behind the series a course includes: their tests belong to the course too. */
async function includedSeriesBatches(courseId: string | Types.ObjectId, onWebsite: boolean): Promise<Types.ObjectId[]> {
  const series = await Course.find({ kind: "test_series", includedIn: courseId, ...(onWebsite && { isPublished: true, "schedule.isPublic": { $ne: false } }) }, { _id: 1 }).lean();
  const batches = await Batch.find({ course: { $in: series.map((s) => s._id) }, ...(onWebsite && { isOpenForEnrolment: { $ne: false } }) }, { _id: 1 }).lean();
  return batches.map((b) => b._id);
}

/**
 * What the website shows of a course's or test series' dates, for its open batches. A series has tests only.
 * Empty when staff have hidden the schedule.
 */
export async function publicSchedule(courseId: string): Promise<PublicSchedule> {
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAGS.schedule, CACHE_TAGS.catalog, CACHE_TAGS.people);
  await connectDB();
  const course = await Course.findById(courseId, { schedule: 1, kind: 1 }).lean();
  if (!course || course.schedule?.isPublic === false) return { entries: [], subjects: [], asOf: todayInIndia(new Date()) };
  const batches = await Batch.find({ course: course._id, isOpenForEnrolment: { $ne: false } }, { name: 1 }).sort({ startDate: 1 }).lean();
  const ids = batches.map((b) => b._id);
  if (course.kind === "test_series") return scheduleOf([], ids);
  return scheduleOf(ids, [...ids, ...(await includedSeriesBatches(course._id, true))], batches);
}

/** The same for a student's own dashboard: their batch, with the tests of every series it includes. Check their access first. */
export async function studentSchedule(of: { course: string; batch: Types.ObjectId | string; isSeries: boolean }): Promise<PublicSchedule> {
  await connectDB();
  const [own] = await Batch.find({ _id: of.batch }, { name: 1 }).lean();
  if (!own) return { entries: [], subjects: [], asOf: todayInIndia(new Date()) };
  if (of.isSeries) return scheduleOf([], [own._id]);
  return scheduleOf([own._id], [own._id, ...(await includedSeriesBatches(of.course, false))]);
}
