import mongoose, { type Types } from "mongoose";
import type { Actor } from "@/lib/admin/actor";
import { batchLabels } from "@/lib/admin/classes/classes";
import { toCsv } from "@/lib/csv";
import { connectDB } from "@/lib/db/connect";
import { Attempt, Batch, Chapter, Enrolment, Subject, Test } from "@/lib/db/models";
import type { AttemptResult } from "@/lib/exams/evaluate";
import { batchAttendance, type AttendanceSummary } from "@/lib/classes/attendance";
import { enrolmentsForTestBatches } from "@/lib/exams/access";
import { batchScope } from "@/lib/exams/scope";
import { userNames } from "@/lib/questions/questions";
import { accuracy, distribution, mean, mergeTallies, percentOf, type Bucket } from "./stats";
import type { AreaRow } from "./student";

export const DEFAULT_LAST_N = 3;
export const DEFAULT_BELOW = 40;

export type ReportOptions = { lastN: number; below: number };

/** Reads ?n= and ?below= from the URL, keeping them in range. */
export function readReportOptions(sp: Record<string, string | string[] | undefined>): ReportOptions {
  const num = (v: unknown, fallback: number, min: number, max: number) => {
    const n = typeof v === "string" && v.trim() !== "" ? Math.round(Number(v)) : NaN;
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  };
  return { lastN: num(sp.n, DEFAULT_LAST_N, 1, 10), below: num(sp.below, DEFAULT_BELOW, 0, 100) };
}

async function scopedBatchIds(actor: Actor): Promise<Types.ObjectId[]> {
  const scope = await batchScope(actor);
  return scope ?? (await Batch.find({}, { _id: 1 }).lean()).map((b) => b._id);
}

export type ReportBatchRow = { id: string; label: string; students: number; tests: number };

/** Batches the actor may see reports for, with student and test counts. */
export async function reportBatches(actor: Actor): Promise<ReportBatchRow[]> {
  await connectDB();
  const ids = await scopedBatchIds(actor);
  const [labels, students, tests] = await Promise.all([
    batchLabels(ids),
    Promise.all(ids.map(async (b) => ({ _id: b, n: (await Enrolment.distinct("student", await enrolmentsForTestBatches([b]))).length }))),
    Test.aggregate<{ _id: Types.ObjectId; n: number }>([
      { $match: { batches: { $in: ids }, status: { $in: ["published", "closed"] } } },
      { $unwind: "$batches" },
      { $match: { batches: { $in: ids } } },
      { $group: { _id: "$batches", n: { $sum: 1 } } },
    ]),
  ]);
  const s = new Map(students.map((x) => [x._id.toString(), x.n]));
  const t = new Map(tests.map((x) => [x._id.toString(), x.n]));
  return ids
    .map((b) => ({ id: b.toString(), label: labels.get(b.toString()) ?? "Batch", students: s.get(b.toString()) ?? 0, tests: t.get(b.toString()) ?? 0 }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

export type BatchStudent = { id: string; name: string; email: string; status: string };
export type BatchTestRow = {
  id: string; title: string; at: string; status: string; maxScore: number; questions: number;
  attempted: number; eligible: number; averagePercent: number | null; averageScore: number | null; highestPercent: number | null; lowestPercent: number | null;
  distribution: Bucket[];
};
export type AttentionRow = { studentId: string; name: string; email: string; average: number; counted: number; missed: number };
export type BatchReport = {
  batch: { id: string; label: string };
  options: ReportOptions;
  students: BatchStudent[];
  tests: BatchTestRow[];
  subjects: AreaRow[];
  chapters: AreaRow[];
  needsAttention: AttentionRow[];
  /** The tests the "needs attention" list looked at, newest first. */
  attentionTests: { id: string; title: string }[];
  /** Live class attendance over the batch's classes with a saved sheet. A student with no marks has null. */
  attendance: { classes: number; rows: { student: BatchStudent; summary: AttendanceSummary | null }[] };
  /** For each student, their first-attempt score % at each test (null: no attempt) and their average. */
  matrix: { student: BatchStudent; percents: (number | null)[]; average: number | null }[];
};

type LeanTestSummary = {
  _id: Types.ObjectId; title: string; status: string; windowStart: Date | null; windowEnd: Date | null; publishedAt: Date | null; createdAt: Date;
  sections: { marksPerQuestion: number; questions: { key: string }[] }[];
};
type LeanAttemptSummary = { _id: Types.ObjectId; test: Types.ObjectId; student: Types.ObjectId; attemptNo: number; result: Omit<AttemptResult, "questions"> };

const STATUS_LABEL: Record<string, string> = { active: "Active", suspended: "Suspended", expired: "Expired", refunded: "Refunded", moved: "Moved" };

/** One batch's results: per-test statistics, subject and chapter accuracy, and who needs attention. Null if the actor can't see the batch. */
export async function batchReport(actor: Actor, batchId: string, options: ReportOptions, now = new Date()): Promise<BatchReport | null> {
  if (!mongoose.isValidObjectId(batchId)) return null;
  await connectDB();
  const scope = await batchScope(actor);
  if (scope && !scope.some((b) => b.toString() === batchId)) return null;
  const batch = await Batch.findById(batchId, { _id: 1 }).lean();
  if (!batch) return null;
  const bid = batch._id;

  const [labels, enrolments, tests] = await Promise.all([
    batchLabels([bid]),
    Enrolment.find(await enrolmentsForTestBatches([bid]), { student: 1, status: 1, validUntil: 1, createdAt: 1 }).sort({ createdAt: 1 }).lean(),
    Test.find({ batches: bid, status: { $in: ["published", "closed"] } }, { title: 1, status: 1, windowStart: 1, windowEnd: 1, publishedAt: 1, createdAt: 1, "sections.marksPerQuestion": 1, "sections.questions.key": 1 })
      .lean<LeanTestSummary[]>(),
  ]);

  // The latest enrolment decides the shown status, but one that still works wins (a series can come from two courses).
  const statusOf = new Map<string, string>();
  for (const e of enrolments) {
    const expired = e.status === "active" && e.validUntil && e.validUntil <= now;
    const label = STATUS_LABEL[expired ? "expired" : e.status] ?? e.status;
    if (statusOf.get(e.student.toString()) !== STATUS_LABEL.active) statusOf.set(e.student.toString(), label);
  }
  const studentIds = [...statusOf.keys()].map((s) => new mongoose.Types.ObjectId(s));
  const [names, users] = await Promise.all([
    userNames(studentIds),
    mongoose.connection.db!.collection("users").find({ _id: { $in: studentIds } }, { projection: { email: 1 } }).toArray(),
  ]);
  const emailOf = new Map(users.map((u) => [u._id.toString(), String(u.email ?? "")]));
  const students: BatchStudent[] = studentIds
    .map((id) => ({ id: id.toString(), name: names.get(id.toString()) ?? "Student", email: emailOf.get(id.toString()) ?? "", status: statusOf.get(id.toString())! }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const att = await batchAttendance(bid, studentIds);

  const when = (t: LeanTestSummary) => t.windowStart ?? t.publishedAt ?? t.createdAt;
  tests.sort((a, b) => when(a).getTime() - when(b).getTime());

  // Each student's first finished attempt at each test.
  const attempts = await Attempt.find(
    { test: { $in: tests.map((t) => t._id) }, student: { $in: studentIds }, result: { $ne: null } },
    { test: 1, student: 1, attemptNo: 1, "result.score": 1, "result.maxScore": 1, "result.subjectBreakdown": 1, "result.chapterBreakdown": 1 },
  ).sort({ attemptNo: 1 }).lean<LeanAttemptSummary[]>();
  const first = new Map<string, LeanAttemptSummary>();
  for (const a of attempts) {
    const k = `${a.test}:${a.student}`;
    if (!first.has(k)) first.set(k, a);
  }
  const firstAttempts = [...first.values()];
  const pct = (a: LeanAttemptSummary) => percentOf(a.result.score, a.result.maxScore);

  const testRows: BatchTestRow[] = tests.map((t) => {
    const mine = students.map((s) => first.get(`${t._id}:${s.id}`)).filter((a): a is LeanAttemptSummary => Boolean(a));
    const percents = mine.map(pct);
    return {
      id: t._id.toString(), title: t.title, at: when(t).toISOString(), status: t.status,
      maxScore: t.sections.reduce((m, s) => m + s.questions.length * s.marksPerQuestion, 0),
      questions: t.sections.reduce((n, s) => n + s.questions.length, 0),
      attempted: mine.length, eligible: students.length,
      averagePercent: mean(percents), averageScore: mean(mine.map((a) => a.result.score)),
      highestPercent: percents.length ? Math.max(...percents) : null, lowestPercent: percents.length ? Math.min(...percents) : null,
      distribution: distribution(percents),
    };
  });

  const subjectTallies = mergeTallies(firstAttempts.flatMap((a) => a.result.subjectBreakdown.map((s) => ({ key: s.subjectId, ...s }))));
  const chapterTallies = mergeTallies(firstAttempts.flatMap((a) => a.result.chapterBreakdown.map((c) => ({ key: c.chapterId, ...c }))));
  const chapterSubject = new Map(firstAttempts.flatMap((a) => a.result.chapterBreakdown.map((c) => [c.chapterId, c.subjectId] as const)));
  const [subjectDocs, chapterDocs] = await Promise.all([
    Subject.find({ _id: { $in: [...subjectTallies.keys(), ...chapterSubject.values()] } }, { name: 1 }).lean(),
    Chapter.find({ _id: { $in: [...chapterTallies.keys()] } }, { name: 1 }).lean(),
  ]);
  const sn = new Map(subjectDocs.map((s) => [s._id.toString(), s.name]));
  const cn = new Map(chapterDocs.map((c) => [c._id.toString(), c.name]));
  const area = (id: string, name: string, c: { correct: number; incorrect: number; unanswered: number }, subject?: string): AreaRow => ({
    id, name, subject, ...c, answered: c.correct + c.incorrect, accuracy: accuracy(c),
  });

  // Needs attention: the last N tests that have opened. A missed test counts as 0% once it can't be taken any more.
  const opened = tests.filter((t) => !t.windowStart || t.windowStart <= now).slice(-options.lastN).reverse();
  const over = (t: LeanTestSummary) => t.status === "closed" || (t.windowEnd !== null && t.windowEnd <= now);
  const needsAttention: AttentionRow[] = [];
  for (const s of students) {
    const values: number[] = [];
    let missed = 0;
    for (const t of opened) {
      const a = first.get(`${t._id}:${s.id}`);
      if (a) values.push(pct(a));
      else if (over(t)) {
        values.push(0);
        missed += 1;
      }
    }
    const avg = mean(values);
    if (avg !== null && avg < options.below) needsAttention.push({ studentId: s.id, name: s.name, email: s.email, average: avg, counted: values.length, missed });
  }
  needsAttention.sort((a, b) => a.average - b.average || a.name.localeCompare(b.name));

  return {
    batch: { id: bid.toString(), label: labels.get(bid.toString()) ?? "Batch" },
    options,
    students,
    tests: testRows,
    subjects: [...subjectTallies].map(([id, c]) => area(id, sn.get(id) ?? "Subject", c)).sort((a, b) => a.name.localeCompare(b.name)),
    chapters: [...chapterTallies]
      .map(([id, c]) => area(id, cn.get(id) ?? "Chapter", c, sn.get(chapterSubject.get(id) ?? "") ?? ""))
      .sort((a, b) => (a.subject ?? "").localeCompare(b.subject ?? "") || a.name.localeCompare(b.name)),
    needsAttention,
    attentionTests: opened.map((t) => ({ id: t._id.toString(), title: t.title })),
    attendance: { classes: att.classes, rows: students.map((s) => ({ student: s, summary: att.byStudent.get(s.id) ?? null })) },
    matrix: students.map((s) => {
      const percents = tests.map((t) => {
        const a = first.get(`${t._id}:${s.id}`);
        return a ? pct(a) : null;
      });
      return { student: s, percents, average: mean(percents.filter((p): p is number => p !== null)) };
    }),
  };
}

/** One row per student, one column per test (first-attempt score %), their average, then their class attendance. */
export function batchCsv(r: BatchReport): string {
  const att = new Map(r.attendance.rows.map((a) => [a.student.id, a.summary]));
  return toCsv([
    ["Student", "Email", "Enrolment", ...r.tests.map((t) => `${t.title} (%)`), "Average (%)", "Classes present", "Classes late", "Classes absent", "Attendance (%)"],
    ...r.matrix.map((m) => {
      const a = att.get(m.student.id);
      return [
        m.student.name, m.student.email, m.student.status, ...m.percents.map((p) => (p === null ? "" : p)), m.average ?? "",
        a?.present ?? "", a?.late ?? "", a?.absent ?? "", a?.rate ?? "",
      ];
    }),
  ]);
}
