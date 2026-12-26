import mongoose, { type Types } from "mongoose";
import type { Actor } from "@/lib/admin/actor";
import { seriesBatchIds } from "@/lib/admin/catalog/series-batches";
import { batchLabels } from "@/lib/admin/classes/classes";
import { AdminRuleError, FieldError, NotFoundError } from "@/lib/admin/errors";
import { writeAudit } from "@/lib/audit/write-audit";
import { addDays, step } from "@/lib/calendar/range";
import { activeBatchIds } from "@/lib/classes/student";
import { connectDB } from "@/lib/db/connect";
import { Batch, PlanItem, Subject, TeacherAssignment, Test, type PlanItemDoc } from "@/lib/db/models";
import { testBatchIds } from "@/lib/exams/access";
import { areaOf, type TestArea } from "@/lib/exams/area";
import { testBatchOptions } from "@/lib/exams/builder";
import { ALL_SUBJECTS, type PlanKind } from "./labels";
import type { PlanItemInput } from "./schema";

type Filter = Record<string, unknown>;
export type LeanPlan = PlanItemDoc & { _id: Types.ObjectId };
export type Option = { value: string; label: string };

/** A line of the study plan as anyone may see it. */
export type PlanView = {
  id: string; kind: PlanKind; unit: string; title: string; syllabus: string; subjectId: string; subject: string; fromDay: string; toDay: string;
};
export type PlanRow = PlanView & {
  batches: { id: string; label: string }[];
  /** Who its test is for: everyone with the series, or the students of course batches only. */
  area: TestArea;
  test: { id: string; title: string; status: "draft" | "published" | "closed"; area: TestArea } | null;
  canEdit: boolean;
};

const oid = (id: string) => new mongoose.Types.ObjectId(id);
const audit = (actor: Actor, action: string, id: string, meta: Record<string, unknown> = {}) =>
  writeAudit({ actorId: actor.id, actorRole: actor.role, action: `plan.${action}`, targetType: "plan", targetId: id, meta });

// ---------- Who may do what ----------

/** Which lines someone may see at all. Students get planned tests like real tests, and the rest like classes. */
export async function visiblePlan(user: Actor, now = new Date()): Promise<Filter> {
  if (user.role === "admin") return {};
  if (user.role === "teacher") return { batches: { $in: await TeacherAssignment.distinct("batch", { teacher: user.id }) } };
  const [tests, own] = await Promise.all([testBatchIds(user.id, now), activeBatchIds(user.id, now)]);
  return { $or: [{ kind: "test", batches: { $in: tests } }, { kind: { $ne: "test" }, batches: { $in: own } }] };
}

type MayChange = (subject: string, batches: string[]) => boolean;

/** A teacher may change a line when they teach its subject in every batch it is for, whoever made it. */
async function changeRule(actor: Actor): Promise<MayChange> {
  if (actor.role === "admin") return () => true;
  if (actor.role !== "teacher") return () => false;
  const mine = new Map((await TeacherAssignment.find({ teacher: actor.id }).lean()).map((a) => [a.batch.toString(), new Set(a.subjects.map(String))]));
  return (subject, batches) => batches.length > 0 && batches.every((b) => mine.get(b)?.has(subject));
}
const mayChange = (rule: MayChange, d: Pick<PlanItemDoc, "subject" | "batches">) => rule(d.subject?.toString() ?? "", d.batches.map(String));

async function managed(actor: Actor, id: string): Promise<LeanPlan> {
  if (!mongoose.isValidObjectId(id)) throw new NotFoundError("This entry");
  await connectDB();
  const doc = await PlanItem.findById(id).lean<LeanPlan>();
  if (!doc) throw new NotFoundError("This entry");
  if (!mayChange(await changeRule(actor), doc)) throw new AdminRuleError("You can change only entries of subjects you teach, when they are only for your own batches and test series.");
  return doc;
}

/** Everything a saved line must obey that the form alone can't check. Shared with the file upload. */
export async function planChecker(actor: Actor): Promise<(input: PlanItemInput) => FieldError | null> {
  await connectDB();
  const [rule, series, batches, subjects] = await Promise.all([changeRule(actor), seriesBatchIds(), Batch.distinct("_id"), Subject.distinct("_id")]);
  const [seriesSet, batchSet, subjectSet] = [new Set(series.map(String)), new Set(batches.map(String)), new Set(subjects.map(String))];
  return (input) => {
    if (input.batches.some((b) => !batchSet.has(b))) return new FieldError("batches", "A chosen batch no longer exists");
    if (input.subjectId && !subjectSet.has(input.subjectId)) return new FieldError("subjectId", "This subject no longer exists");
    const inSeries = input.batches.filter((b) => seriesSet.has(b)).length;
    if (input.kind !== "test" && inSeries) return new FieldError("batches", "A test series can only have tests. Choose a course batch");
    if (inSeries && inSeries < input.batches.length) return new FieldError("batches", "Choose test series or course batches, not both");
    if (rule(input.subjectId, input.batches)) return null;
    if (!input.subjectId) return new FieldError("subjectId", "Choose a subject you teach. Only an admin can plan a test over all subjects");
    return new FieldError("batches", "Choose only batches and test series where you teach this subject");
  };
}

// ---------- Reading ----------

export const planView = (d: LeanPlan, subjects: Map<string, string>): PlanView => ({
  id: d._id.toString(), kind: d.kind, unit: d.unit ?? "", title: d.title, syllabus: d.syllabus ?? "",
  subjectId: d.subject?.toString() ?? "", subject: d.subject ? subjects.get(d.subject.toString()) ?? "" : ALL_SUBJECTS, fromDay: d.fromDay, toDay: d.toDay,
});

export async function subjectNames(docs: Pick<LeanPlan, "subject">[]): Promise<Map<string, string>> {
  const list = await Subject.find({ _id: { $in: docs.flatMap((d) => d.subject ?? []) } }, { name: 1 }).lean();
  return new Map(list.map((s) => [s._id.toString(), s.name]));
}

export async function toPlanRows(docs: LeanPlan[], actor: Actor): Promise<PlanRow[]> {
  const [subjects, labels, series, rule, tests] = await Promise.all([
    subjectNames(docs), batchLabels(docs.flatMap((d) => d.batches)), seriesBatchIds(), changeRule(actor),
    Test.find({ _id: { $in: docs.flatMap((d) => d.test ?? []) } }, { title: 1, status: 1, area: 1 }).lean(),
  ]);
  const inSeries = new Set(series.map(String));
  return docs.map((d) => {
    const t = tests.find((x) => d.test?.equals(x._id));
    return {
      ...planView(d, subjects),
      batches: d.batches.map((b) => ({ id: b.toString(), label: labels.get(b.toString()) ?? "Batch removed" })),
      area: d.batches.some((b) => inSeries.has(b.toString())) ? "series" : "course",
      test: t ? { id: t._id.toString(), title: t.title, status: t.status, area: areaOf(t) } : null,
      canEdit: mayChange(rule, d),
    };
  });
}

/** Leaves out planned tests whose real test is published or closed: that test is shown instead. */
export async function stillPlanned(docs: LeanPlan[]): Promise<LeanPlan[]> {
  const made = docs.flatMap((d) => d.test ?? []);
  if (made.length === 0) return docs;
  const out = new Set((await Test.distinct("_id", { _id: { $in: made }, status: { $ne: "draft" } })).map(String));
  return docs.filter((d) => !d.test || !out.has(d.test.toString()));
}

const ORDER = { fromDay: 1, toDay: 1, _id: 1 } as const;
export const findPlan = (filter: Filter) => PlanItem.find(filter).sort(ORDER).lean<LeanPlan[]>();
/** Lines that touch any day from `from` to `to`. */
export const during = (from: string, to: string): Filter => ({ fromDay: { $lte: to }, toDay: { $gte: from } });

/** The staff list. `month` is "YYYY-MM"; without it, every month. */
export async function listPlan(actor: Actor, f: { subject?: string; batch?: string; month?: string } = {}): Promise<PlanRow[]> {
  await connectDB();
  const and: Filter[] = [await visiblePlan(actor)];
  if (f.subject) and.push({ subject: oid(f.subject) });
  if (f.batch) and.push({ batches: oid(f.batch) });
  if (f.month) and.push(during(`${f.month}-01`, addDays(step("month", `${f.month}-01`, 1), -1)));
  return toPlanRows(await findPlan({ $and: and }), actor);
}

/** The first and last month with anything in it, for the month links. */
export async function planMonths(actor: Actor): Promise<string[]> {
  await connectDB();
  const days: string[] = await PlanItem.distinct("fromDay", await visiblePlan(actor));
  return [...new Set(days.map((d) => d.slice(0, 7)))].sort();
}

export async function getPlanItem(actor: Actor, id: string): Promise<PlanRow | null> {
  if (!mongoose.isValidObjectId(id)) return null;
  await connectDB();
  const docs = await findPlan({ $and: [{ _id: oid(id) }, await visiblePlan(actor)] });
  return (await toPlanRows(docs, actor))[0] ?? null;
}

/** The next planned tests this person can make and hasn't yet, for the top of the Tests page. */
export async function testsToMake(actor: Actor, today: string, limit = 5): Promise<PlanRow[]> {
  await connectDB();
  const docs = await findPlan({ $and: [{ kind: "test", test: null, toDay: { $gte: today } }, await visiblePlan(actor)] });
  const rule = await changeRule(actor);
  return toPlanRows(docs.filter((d) => mayChange(rule, d)).slice(0, limit), actor);
}

/** Who a line can be for. Everything offers course batches; only tests offer test series. */
export async function planBatchOptions(actor: Actor): Promise<{ courses: Option[]; series: Option[] }> {
  const [courses, series] = await Promise.all([testBatchOptions(actor, "course"), testBatchOptions(actor, "series")]);
  return { courses, series };
}

/** Every subject for admins, and the ones they teach for teachers. */
export async function planSubjects(actor: Actor): Promise<Option[]> {
  await connectDB();
  const filter = actor.role === "admin" ? {} : { _id: { $in: await TeacherAssignment.distinct("subjects", { teacher: actor.id }) } };
  return (await Subject.find(filter, { name: 1 }).sort({ name: 1 }).lean()).map((s) => ({ value: s._id.toString(), label: s.name }));
}

// ---------- Changing ----------

export const planDoc = (input: PlanItemInput, actor: Actor) => ({
  kind: input.kind, unit: input.unit, title: input.title, syllabus: input.syllabus, subject: input.subjectId ? oid(input.subjectId) : null,
  fromDay: input.fromDay, toDay: input.toDay, batches: [...new Set(input.batches)].map(oid), updatedBy: oid(actor.id),
});

export async function savePlanItem(actor: Actor, input: PlanItemInput, id?: string): Promise<string> {
  const before = id ? await managed(actor, id) : null;
  const problem = (await planChecker(actor))(input);
  if (problem) throw problem;
  if (before?.test && input.kind !== "test") throw new FieldError("kind", "A test has already been made from this entry, so it stays a test");
  const doc = planDoc(input, actor);
  if (!before) {
    const made = await PlanItem.create({ ...doc, createdBy: oid(actor.id) });
    await audit(actor, "created", made._id.toString(), { kind: input.kind, title: input.title, fromDay: input.fromDay, toDay: input.toDay });
    return made._id.toString();
  }
  await PlanItem.updateOne({ _id: before._id }, { $set: doc });
  await audit(actor, "updated", id!, { title: input.title, from: [before.fromDay, before.toDay], to: [input.fromDay, input.toDay] });
  return id!;
}

/** Removes the line only. A test already made from it stays. */
export async function deletePlanItem(actor: Actor, id: string): Promise<void> {
  const doc = await managed(actor, id);
  await PlanItem.deleteOne({ _id: doc._id });
  await audit(actor, "deleted", id, { kind: doc.kind, title: doc.title, fromDay: doc.fromDay });
}

const ALREADY = "A test has already been made from this entry. Open that test instead.";

/** Joins a planned test to the real one. Only once: the first test made wins. */
export async function linkPlanToTest(actor: Actor, planId: string, testId: string): Promise<void> {
  const doc = await managed(actor, planId);
  if (doc.kind !== "test") throw new AdminRuleError("Only a planned test can become a test.");
  const res = await PlanItem.updateOne({ _id: doc._id, kind: "test", test: null }, { $set: { test: oid(testId), updatedBy: oid(actor.id) } });
  if (res.modifiedCount === 0) throw new AdminRuleError(ALREADY);
  await audit(actor, "test_made", planId, { test: testId });
}

/** Full-length for a test over several subjects, a chapter test for the rest. Staff can change it. */
export const plannedType = (p: PlanRow) => (p.subjectId ? "chapter" : "mock");

/** A planned test that can still become a real one. Throws when it can't. */
export async function plannedTest(actor: Actor, id: string): Promise<PlanRow> {
  const doc = await managed(actor, id);
  if (doc.kind !== "test") throw new AdminRuleError("Only a planned test can become a test.");
  if (doc.test) throw new AdminRuleError(ALREADY);
  return (await toPlanRows([doc], actor))[0];
}

/** Makes a test for a planned one. If they can't be joined, the new test is removed again, so none is left loose. */
export async function makePlannedTest(actor: Actor, planId: string, make: () => Promise<string>): Promise<string> {
  await plannedTest(actor, planId);
  const testId = await make();
  try {
    await linkPlanToTest(actor, planId, testId);
  } catch (err) {
    await Test.deleteOne({ _id: testId, status: "draft" });
    throw err;
  }
  return testId;
}

/** When batches are deleted: takes them off the plan, and removes lines that were for nobody else. */
export async function dropPlanBatches(ids: Types.ObjectId[]): Promise<void> {
  await PlanItem.updateMany({ batches: { $in: ids } }, { $pull: { batches: { $in: ids } } });
  await PlanItem.deleteMany({ batches: { $size: 0 } });
}
