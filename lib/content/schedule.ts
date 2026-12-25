import { cacheLife, cacheTag } from "next/cache";
import type { Types } from "mongoose";
import { toDateInput } from "@/lib/admin/dates";
import { connectDB } from "@/lib/db/connect";
import { APPROVED_CLASS, Batch, Course, Faculty, LiveClass, Subject, Test } from "@/lib/db/models";
import { TEST_TYPE_LABELS } from "@/lib/exams/labels";
import { formatTime } from "@/lib/format";
import { todayInIndia } from "@/lib/auth/age";
import { CACHE_TAGS } from "./cache-tags";

/** One line of the public schedule. Never carries a meeting link, a note or an id. */
export type ScheduleEntry = {
  kind: "class" | "test";
  /** "YYYY-MM-DD" in India. */
  day: string;
  time: string;
  title: string;
  /** The class's subject, or the kind of test. */
  label: string;
  teacher: string;
  /** Only when the course has several open batches, so visitors can tell them apart. */
  batch: string;
};
export type PublicSchedule = { entries: ScheduleEntry[]; /** The day this was worked out. */ asOf: string };

/**
 * What the website shows of a course's or test series' dates: approved classes that aren't cancelled, and published
 * tests with an opening date, for its open batches. Empty when staff have hidden the schedule.
 */
export async function publicSchedule(courseId: string): Promise<PublicSchedule> {
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAGS.schedule, CACHE_TAGS.catalog, CACHE_TAGS.people);
  await connectDB();
  const asOf = todayInIndia(new Date());
  const course = await Course.findById(courseId, { schedule: 1, kind: 1 }).lean();
  if (!course || course.schedule?.isPublic === false) return { entries: [], asOf };
  const batches = await Batch.find({ course: course._id, isOpenForEnrolment: { $ne: false } }, { name: 1 }).sort({ startDate: 1 }).lean();
  const ids = batches.map((b) => b._id);
  const [classes, tests] = await Promise.all([
    course.kind === "test_series" ? [] : LiveClass.find({ ...APPROVED_CLASS, batches: { $in: ids }, status: { $ne: "cancelled" } }, { title: 1, subject: 1, teacher: 1, startAt: 1, batches: 1 }).lean(),
    Test.find({ status: "published", batches: { $in: ids }, windowStart: { $ne: null } }, { title: 1, type: 1, windowStart: 1, batches: 1 }).lean(),
  ]);
  const [subjects, faculty] = await Promise.all([
    Subject.find({ _id: { $in: classes.map((c) => c.subject) } }, { name: 1 }).lean(),
    Faculty.find({ _id: { $in: classes.flatMap((c) => c.teacher ?? []) }, isPublished: true }, { name: 1 }).lean(), // only teachers the website already names
  ]);
  const subject = new Map(subjects.map((s) => [s._id.toString(), s.name]));
  const teacher = new Map(faculty.map((f) => [f._id.toString(), f.name]));
  const batchNames = (of: Types.ObjectId[]) => (batches.length < 2 ? "" : batches.filter((b) => of.some((x) => x.equals(b._id))).map((b) => b.name).join(", "));
  const rows = [
    ...classes.map((c) => ({ at: c.startAt, kind: "class" as const, title: c.title, label: subject.get(c.subject.toString()) ?? "", teacher: teacher.get(c.teacher?.toString() ?? "") ?? "", batch: batchNames(c.batches) })),
    ...tests.map((t) => ({ at: t.windowStart!, kind: "test" as const, title: t.title, label: TEST_TYPE_LABELS[t.type], teacher: "", batch: batchNames(t.batches) })),
  ].sort((a, b) => a.at.getTime() - b.at.getTime());
  return { asOf, entries: rows.map(({ at, ...r }) => ({ ...r, day: toDateInput(at), time: formatTime(at.toISOString()) })) };
}
