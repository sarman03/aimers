import mongoose, { type Types } from "mongoose";
import { testBatchIds } from "@/lib/exams/access";
import { areaOf, type TestArea } from "@/lib/exams/area";
import { batchLabels } from "@/lib/admin/classes/classes";
import type { Role } from "@/lib/auth/roles";
import { facultyIdFor } from "@/lib/classes/access";
import { activeBatchIds, CLASS_PUBLIC_FIELDS, toClassViews, withStudentMarks, type ClassView } from "@/lib/classes/student";
import { seriesInfo, type SeriesInfo } from "@/lib/classes/series";
import { connectDB } from "@/lib/db/connect";
import { APPROVED_CLASS, Attempt, Batch, Course, Faculty, LiveClass, Question, Subject, TeacherAssignment, Test, type LiveClassDoc, type TestDoc } from "@/lib/db/models";
import { TEST_TYPE_LABELS } from "@/lib/exams/labels";
import { toDateInput } from "@/lib/admin/dates";
import { during, findPlan, stillPlanned, toPlanRows, visiblePlan, type PlanRow } from "@/lib/plan/plan";
import type { CalendarFilters } from "./range";

type User = { id: string; role: Role };
type Filter = Record<string, unknown>;
type LeanClass = LiveClassDoc & { _id: Types.ObjectId };
type LeanTest = TestDoc & { _id: Types.ObjectId };

/** A class on the calendar. Like ClassView, it never carries the meeting link. */
export type CalendarClass = ClassView & {
  kind: "class"; subjectId: string; teacherId: string;
  /** This teacher asked for it, so they can move or cancel it. */
  mine: boolean;
  /** Its repeating set. Filled in only by calendarItem(). */
  series: SeriesInfo | null;
};
export type CalendarTest = {
  kind: "test"; id: string; title: string; area: TestArea; typeLabel: string; status: TestDoc["status"]; batches: string[]; isFree: boolean;
  durationMin: number; windowStart: string | null; windowEnd: string | null;
  /** The student's latest finished attempt. Filled in only by calendarItem(). */
  resultId: string | null;
};
/** A line of the study plan: days without a time. Gone once a planned test's real test is published. */
export type CalendarPlan = { kind: "plan"; id: string; title: string; entry: PlanRow };
export type CalendarData = { classes: CalendarClass[]; tests: CalendarTest[]; undated: CalendarTest[]; plan: CalendarPlan[] };

const oid = (id: string) => new mongoose.Types.ObjectId(id);
const users = () => mongoose.connection.db!.collection("users");
const NOTHING: Filter = { _id: { $in: [] } };
const OPEN_ANY_TIME_LIMIT = 20;

/** Which classes this person may see at all. Every query goes through here; filters are only added on top. */
async function visibleClasses(user: User, now: Date): Promise<Filter> {
  if (user.role === "admin") return {};
  if (user.role === "student") return { ...APPROVED_CLASS, batches: { $in: await activeBatchIds(user.id, now) } };
  const [faculty, batches] = await Promise.all([facultyIdFor(user.id), TeacherAssignment.distinct("batch", { teacher: user.id })]);
  const mine: Filter[] = [{ batches: { $in: batches } }, { createdBy: oid(user.id) }];
  if (faculty) mine.push({ teacher: faculty });
  return { $and: [{ $or: mine }, { $or: [{ approval: { $ne: "declined" } }, { createdBy: oid(user.id) }] }] };
}

/** Which tests this person may see at all: the same rules as the Tests pages. */
async function visibleTests(user: User, now: Date): Promise<Filter> {
  if (user.role === "admin") return {};
  if (user.role === "teacher") return { $or: [{ createdBy: oid(user.id) }, { batches: { $in: await TeacherAssignment.distinct("batch", { teacher: user.id }) } }] };
  const [batches, taken] = await Promise.all([testBatchIds(user.id, now), Attempt.distinct("test", { student: user.id })]);
  return { $or: [{ status: "published", $or: [{ batches: { $in: batches } }, { isFree: true }] }, { _id: { $in: taken }, status: { $ne: "draft" } }] };
}

async function toCalendarClasses(docs: LeanClass[], user: User, now: Date): Promise<CalendarClass[]> {
  const views = await toClassViews(docs, now);
  return views.map((v, i) => ({
    ...v, kind: "class", subjectId: docs[i].subject.toString(), teacherId: docs[i].teacher?.toString() ?? "",
    mine: user.role === "teacher" && docs[i].createdBy?.toString() === user.id, series: null,
  }));
}

async function toCalendarTests(docs: LeanTest[]): Promise<CalendarTest[]> {
  const labels = await batchLabels(docs.flatMap((d) => d.batches));
  return docs.map((d) => ({
    kind: "test", id: d._id.toString(), title: d.title, area: areaOf(d), typeLabel: TEST_TYPE_LABELS[d.type], status: d.status, isFree: d.isFree, durationMin: d.durationMin,
    batches: d.batches.map((b) => labels.get(b.toString()) ?? "Batch removed"),
    windowStart: d.windowStart?.toISOString() ?? null, windowEnd: d.windowEnd?.toISOString() ?? null, resultId: null,
  }));
}

const STATUS_FILTER: Record<CalendarFilters["status"], Filter> = {
  "": { approval: { $ne: "declined" } },
  pending: { approval: "pending", status: { $ne: "cancelled" } },
  scheduled: { ...APPROVED_CLASS, status: { $ne: "cancelled" } },
  cancelled: { status: "cancelled" },
  all: {},
};

async function findClasses(user: User, range: { from: Date; to: Date }, f: CalendarFilters, inBatches: Filter[], now: Date): Promise<LeanClass[]> {
  const and: Filter[] = [await visibleClasses(user, now), ...inBatches, { startAt: { $gte: range.from, $lt: range.to } }];
  if (f.subject) and.push({ subject: oid(f.subject) });
  if (user.role === "admin") {
    and.push(STATUS_FILTER[f.status]);
    if (f.teacher) and.push({ teacher: f.teacher === "none" ? null : oid(f.teacher) });
  }
  if (user.role === "teacher" && f.mine) and.push({ teacher: (await facultyIdFor(user.id)) ?? oid(user.id) });
  return LiveClass.find({ $and: and }, CLASS_PUBLIC_FIELDS).sort({ startAt: 1 }).lean<LeanClass[]>();
}

/** Tests don't store a teacher: they count as the teacher's whose login created them. */
async function testsByTeacher(teacher: string): Promise<Filter> {
  if (teacher === "none") return { createdBy: { $nin: await users().distinct("_id", { faculty: { $ne: null } }) } };
  return { createdBy: { $in: await users().distinct("_id", { faculty: oid(teacher) }) } };
}

/** Keeps tests with a question in this subject. Published tests carry a copy of it; drafts point at the bank. */
async function withSubject(docs: LeanTest[], subject: string): Promise<LeanTest[]> {
  const questions = (d: LeanTest) => d.sections.flatMap((s) => s.questions);
  const unpublished = docs.flatMap(questions).filter((q) => !q.snapshot).map((q) => q.questionId);
  const inBank = new Set((await Question.distinct("_id", { _id: { $in: unpublished }, subject: oid(subject) })).map(String));
  return docs.filter((d) => questions(d).some((q) => (q.snapshot ? q.snapshot.subject?.toString() === subject : inBank.has(q.questionId.toString()))));
}

const TEST_FIELDS = {
  title: 1, type: 1, area: 1, status: 1, batches: 1, isFree: 1, durationMin: 1, windowStart: 1, windowEnd: 1, createdBy: 1,
  "sections.questions.questionId": 1, "sections.questions.snapshot.subject": 1,
} as const;

async function findTests(user: User, { from, to }: { from: Date; to: Date }, f: CalendarFilters, inBatches: Filter[], now: Date): Promise<{ dated: LeanTest[]; undated: LeanTest[] }> {
  const and: Filter[] = [await visibleTests(user, now), ...inBatches];
  if (user.role === "admin") {
    // Tests have no approval and are never cancelled.
    if (f.status === "pending" || f.status === "cancelled") return { dated: [], undated: [] };
    if (f.status === "scheduled") and.push({ status: "published" });
    if (f.teacher) and.push(await testsByTeacher(f.teacher));
  }
  if (user.role === "teacher" && f.mine) and.push({ createdBy: oid(user.id) });
  const inRange: Filter = {
    $or: [
      { windowStart: { $ne: null, $lt: to }, windowEnd: { $gt: from } },
      { windowStart: { $gte: from, $lt: to }, windowEnd: null },
      { windowStart: null, windowEnd: { $gt: from, $lte: to } },
    ],
  };
  const find = (extra: Filter) => Test.find({ $and: [...and, extra] }, TEST_FIELDS).sort({ windowStart: 1, createdAt: -1 }).limit(300).lean<LeanTest[]>();
  let [dated, undated] = await Promise.all([find(inRange), find({ windowStart: null, windowEnd: null, status: { $ne: "closed" } })]);
  if (f.subject) [dated, undated] = await Promise.all([withSubject(dated, f.subject), withSubject(undated, f.subject)]);
  return { dated, undated: undated.slice(0, OPEN_ANY_TIME_LIMIT) };
}

const toCalendarPlan = (entry: PlanRow): CalendarPlan => ({ kind: "plan", id: entry.id, title: entry.title, entry });

async function findPlanned(user: User, range: { from: Date; to: Date }, f: CalendarFilters, inBatches: Filter[], now: Date): Promise<CalendarPlan[]> {
  if (f.kind === "class") return [];
  // The plan has no teacher and no status, so those filters leave it out.
  if (user.role === "admin" && (f.teacher || (f.status && f.status !== "all"))) return [];
  const and: Filter[] = [await visiblePlan(user, now), ...inBatches, during(toDateInput(range.from), toDateInput(new Date(range.to.getTime() - 1)))];
  if (f.kind === "test") and.push({ kind: "test" });
  if (f.subject) and.push({ subject: oid(f.subject) });
  const rows = await toPlanRows(await stillPlanned(await findPlan({ $and: and })), user);
  return rows.filter((r) => !(user.role === "teacher" && f.mine) || r.canEdit).map(toCalendarPlan);
}

/** Everything this person's calendar shows between two moments. Filters narrow what they may see, never widen it. */
export async function calendarItems(user: User, range: { from: Date; to: Date }, f: CalendarFilters, now = new Date()): Promise<CalendarData> {
  await connectDB();
  const inBatches: Filter[] = [];
  if (user.role !== "student") {
    if (f.batch) inBatches.push({ batches: oid(f.batch) });
    if (f.course && user.role === "admin") inBatches.push({ batches: { $in: await Batch.distinct("_id", { course: oid(f.course) }) } });
  }
  const [classes, tests, plan] = await Promise.all([
    f.kind === "test" || f.kind === "plan" ? [] : findClasses(user, range, f, inBatches, now),
    f.kind === "class" || f.kind === "plan" ? { dated: [], undated: [] } : findTests(user, range, f, inBatches, now),
    findPlanned(user, range, f, inBatches, now),
  ]);
  const [c, dated, undated] = await Promise.all([toCalendarClasses(classes, user, now), toCalendarTests(tests.dated), toCalendarTests(tests.undated)]);
  return { classes: c, tests: dated, undated, plan };
}

/** One item for the side panel, from "class:<id>", "test:<id>" or "plan:<id>"; null if it's gone or not theirs to see. */
export async function calendarItem(user: User, ref: string, now = new Date()): Promise<CalendarClass | CalendarTest | CalendarPlan | null> {
  const [kind, id] = ref.split(":");
  if (!mongoose.isValidObjectId(id)) return null;
  await connectDB();
  if (kind === "class") {
    const doc = await LiveClass.findOne({ $and: [{ _id: oid(id) }, await visibleClasses(user, now)] }, CLASS_PUBLIC_FIELDS).lean<LeanClass>();
    if (!doc) return null;
    const item = { ...(await toCalendarClasses([doc], user, now))[0], series: await seriesInfo(id, now) };
    if (user.role !== "student") return item;
    return { ...item, myMark: (await withStudentMarks(user.id, [item]))[0].myMark };
  }
  if (kind === "plan") {
    const [entry] = await toPlanRows(await stillPlanned(await findPlan({ $and: [{ _id: oid(id) }, await visiblePlan(user, now)] })), user);
    return entry ? toCalendarPlan(entry) : null;
  }
  const doc = await Test.findOne({ $and: [{ _id: oid(id) }, kind === "test" ? await visibleTests(user, now) : NOTHING] }, TEST_FIELDS).lean<LeanTest>();
  if (!doc) return null;
  const [item] = await toCalendarTests([doc]);
  const attempt = user.role === "student" ? await Attempt.findOne({ student: user.id, test: doc._id, status: { $ne: "in_progress" } }, { _id: 1 }).sort({ attemptNo: -1 }).lean() : null;
  return { ...item, resultId: attempt?._id.toString() ?? null };
}

export type Option = { value: string; label: string };
export type CalendarOptions = { teachers: Option[]; courses: Option[]; batches: Option[]; subjects: Option[] };

/** The filter lists for this role. `subjects` also fixes each subject's colour, so it keeps its creation order. */
export async function calendarOptions(user: User): Promise<CalendarOptions> {
  await connectDB();
  const subjects = (await Subject.find({}, { name: 1 }).sort({ _id: 1 }).lean()).map((s) => ({ value: s._id.toString(), label: s.name }));
  if (user.role === "student") return { teachers: [], courses: [], batches: [], subjects };
  const admin = user.role === "admin";
  const batchIds: Types.ObjectId[] = admin ? (await Batch.find({}, { _id: 1 }).lean()).map((b) => b._id) : await TeacherAssignment.distinct("batch", { teacher: user.id });
  const [labels, faculty, courses] = await Promise.all([
    batchLabels(batchIds),
    admin ? Faculty.find({}, { name: 1 }).sort({ order: 1, name: 1 }).lean() : [],
    admin ? Course.find({}, { title: 1 }).sort({ title: 1 }).lean() : [],
  ]);
  return {
    teachers: faculty.map((f) => ({ value: f._id.toString(), label: f.name })),
    courses: courses.map((c) => ({ value: c._id.toString(), label: c.title })),
    batches: [...labels].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label)),
    subjects,
  };
}
