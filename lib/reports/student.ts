import type { Types } from "mongoose";
import { connectDB } from "@/lib/db/connect";
import { Attempt, Chapter, Subject, Test } from "@/lib/db/models";
import type { AttemptResult } from "@/lib/exams/evaluate";
import { accuracy, mean, mergeTallies, percentOf, type Counts } from "./stats";

export type AreaRow = Counts & { id: string; name: string; subject?: string; accuracy: number | null; answered: number };
export type StudentResultRow = { attemptId: string; testId: string; title: string; attemptNo: number; at: string; score: number; maxScore: number; percent: number; auto: boolean };

export type StudentPerformance = {
  attempts: number;
  testsTaken: number;
  averagePercent: number | null;
  bestPercent: number | null;
  latestPercent: number | null;
  /** Oldest first, for the chart. */
  timeline: { attemptId: string; title: string; at: string; percent: number }[];
  subjects: AreaRow[];
  chapters: AreaRow[];
  /** Chapters with the lowest accuracy, among those with at least 3 answered questions. */
  weakest: AreaRow[];
  /** Newest first. */
  results: StudentResultRow[];
};

type LeanResultAttempt = { _id: Types.ObjectId; test: Types.ObjectId; attemptNo: number; status: string; submittedAt: Date | null; deadline: Date; result: AttemptResult };

const toRow = (id: string, name: string, c: Counts, subject?: string): AreaRow => ({
  id, name, subject, ...c, answered: c.correct + c.incorrect, accuracy: accuracy(c),
});

/** Everything on the student's Performance page, from every finished attempt. */
export async function studentPerformance(studentId: string): Promise<StudentPerformance> {
  await connectDB();
  const attempts = await Attempt.find(
    { student: studentId, status: { $ne: "in_progress" }, result: { $ne: null } },
    { test: 1, attemptNo: 1, status: 1, submittedAt: 1, deadline: 1, "result.score": 1, "result.maxScore": 1, "result.subjectBreakdown": 1, "result.chapterBreakdown": 1 },
  ).sort({ submittedAt: 1, _id: 1 }).lean<LeanResultAttempt[]>();

  const tests = await Test.find({ _id: { $in: [...new Set(attempts.map((a) => a.test.toString()))] } }, { title: 1 }).lean();
  const title = new Map(tests.map((t) => [t._id.toString(), t.title]));

  const subjectTallies = mergeTallies(attempts.flatMap((a) => a.result.subjectBreakdown.map((s) => ({ key: s.subjectId, ...s }))));
  const chapterTallies = mergeTallies(attempts.flatMap((a) => a.result.chapterBreakdown.map((c) => ({ key: c.chapterId, ...c }))));
  const chapterSubject = new Map(attempts.flatMap((a) => a.result.chapterBreakdown.map((c) => [c.chapterId, c.subjectId] as const)));
  const [subjects, chapters] = await Promise.all([
    Subject.find({ _id: { $in: [...subjectTallies.keys(), ...chapterSubject.values()] } }, { name: 1 }).lean(),
    Chapter.find({ _id: { $in: [...chapterTallies.keys()] } }, { name: 1 }).lean(),
  ]);
  const sn = new Map(subjects.map((s) => [s._id.toString(), s.name]));
  const cn = new Map(chapters.map((c) => [c._id.toString(), c.name]));

  const timeline = attempts.map((a) => ({
    attemptId: a._id.toString(),
    title: title.get(a.test.toString()) ?? "Test",
    at: (a.submittedAt ?? a.deadline).toISOString(),
    percent: percentOf(a.result.score, a.result.maxScore),
  }));
  const percents = timeline.map((t) => t.percent);
  const subjectRows = [...subjectTallies].map(([id, c]) => toRow(id, sn.get(id) ?? "Subject", c)).sort((a, b) => a.name.localeCompare(b.name));
  const chapterRows = [...chapterTallies]
    .map(([id, c]) => toRow(id, cn.get(id) ?? "Chapter", c, sn.get(chapterSubject.get(id) ?? "") ?? ""))
    .sort((a, b) => (a.subject ?? "").localeCompare(b.subject ?? "") || a.name.localeCompare(b.name));

  return {
    attempts: attempts.length,
    testsTaken: new Set(attempts.map((a) => a.test.toString())).size,
    averagePercent: mean(percents),
    bestPercent: percents.length ? Math.max(...percents) : null,
    latestPercent: percents.at(-1) ?? null,
    timeline,
    subjects: subjectRows,
    chapters: chapterRows,
    weakest: chapterRows.filter((c) => c.answered >= 3 && c.accuracy !== null).sort((a, b) => a.accuracy! - b.accuracy!).slice(0, 5),
    results: attempts
      .map((a) => ({
        attemptId: a._id.toString(), testId: a.test.toString(), title: title.get(a.test.toString()) ?? "Test", attemptNo: a.attemptNo,
        at: (a.submittedAt ?? a.deadline).toISOString(), score: a.result.score, maxScore: a.result.maxScore,
        percent: percentOf(a.result.score, a.result.maxScore), auto: a.status === "auto_submitted",
      }))
      .reverse(),
  };
}
