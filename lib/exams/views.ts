import mongoose, { type Types } from "mongoose";
import type { Actor } from "@/lib/admin/actor";
import { batchLabels } from "@/lib/admin/classes/classes";
import { connectDB } from "@/lib/db/connect";
import { Attempt, Chapter, Subject, Test } from "@/lib/db/models";
import { userNames } from "@/lib/questions/questions";
import { enrolmentsForTestBatches, testBatchIds } from "./access";
import { areaOf, type TestArea } from "./area";
import { eligibility, loadAttempt, type LeanAttempt, type LeanTest } from "./attempts";
import type { AttemptResult } from "./evaluate";
import { TEST_TYPE_LABELS } from "./labels";
import { batchScope, canViewTest } from "./scope";
import { SKIP_ID, SKIP_TEXT } from "./skip";
import { typeGroupOf, type TypeGroupKey } from "./type-groups";

const totalQuestions = (t: LeanTest) => t.sections.reduce((n, s) => n + s.questions.length, 0);
const maxScore = (t: LeanTest) => t.sections.reduce((m, s) => m + s.questions.length * s.marksPerQuestion, 0);

/** Whether correct answers and explanations may be shown now, under the test's result policy. */
export function answersVisible(test: LeanTest, now = new Date()): boolean {
  const p = test.resultPolicy?.showAnswers ?? "immediate";
  if (p === "immediate") return true;
  if (p === "after_window") return !test.windowEnd || now >= test.windowEnd;
  return Boolean(test.resultPolicy?.answersReleasedAt);
}

export function answersPolicyNote(test: LeanTest, now = new Date()): string | null {
  if (answersVisible(test, now)) return null;
  if (test.resultPolicy?.showAnswers === "after_window" && test.windowEnd) return `Correct answers will be shown after the test window closes.`;
  return "Correct answers will be shown when your teacher releases them.";
}

/** The option a test adds to each of its questions, if it does. */
const skipOptions = (test: LeanTest) => (test.skipOption ? [{ id: SKIP_ID, text: SKIP_TEXT, image: null }] : []);

// ---------- The exam screen ----------

export type ExamQuestion = {
  key: string; number: number; sectionKey: string; text: string; image: string | null; options: { id: string; text: string; image: string | null }[];
};
export type ExamPayload = {
  attemptId: string; testId: string; title: string; deadline: string; serverNow: string; skipOption: boolean;
  sections: { key: string; name: string; marksPerQuestion: number; negativeMarks: number; blankMarks: number; count: number }[];
  questions: ExamQuestion[];
  answers: Record<string, { selectedOptionId: string | null; markedForReview: boolean }>;
};

/** What the browser gets: questions and options in this attempt's order, without correct answers or explanations. */
export function examPayload(attempt: LeanAttempt, test: LeanTest, now = new Date()): ExamPayload {
  const items = new Map(test.sections.flatMap((s) => s.questions.map((q) => [q.key, { q, section: s.key }] as const)));
  const skip = skipOptions(test);
  const questions: ExamQuestion[] = [];
  for (const o of attempt.order) {
    const it = items.get(o.questionKey);
    if (!it?.q.snapshot) continue;
    const snap = it.q.snapshot;
    const byId = new Map([...snap.options, ...skip].map((x) => [x.id, x]));
    questions.push({
      key: o.questionKey,
      number: questions.length + 1,
      sectionKey: it.section,
      text: snap.text,
      image: snap.image ?? null,
      options: o.options.map((id) => byId.get(id)).filter((x): x is NonNullable<typeof x> => Boolean(x)).map((x) => ({ id: x.id, text: x.text ?? "", image: x.image ?? null })),
    });
  }
  return {
    attemptId: attempt._id.toString(),
    testId: test._id.toString(),
    title: test.title,
    deadline: attempt.deadline.toISOString(),
    serverNow: now.toISOString(),
    skipOption: Boolean(test.skipOption),
    sections: test.sections.map((s) => ({ key: s.key, name: s.name, marksPerQuestion: s.marksPerQuestion, negativeMarks: s.negativeMarks, blankMarks: s.blankMarks ?? 0, count: s.questions.length })),
    questions,
    answers: Object.fromEntries(attempt.answers.map((a) => [a.questionKey, { selectedOptionId: a.selectedOptionId ?? null, markedForReview: a.markedForReview }])),
  };
}

export async function attemptState(studentId: string, attemptId: string, now = new Date()): Promise<{ finished: true; attemptId: string } | { finished: false; payload: ExamPayload }> {
  const { attempt, test } = await loadAttempt(studentId, attemptId, now);
  if (attempt.status !== "in_progress") return { finished: true, attemptId };
  return { finished: false, payload: examPayload(attempt, test, now) };
}

// ---------- Results ----------

export type ResultView = {
  attemptId: string; testId: string; title: string; attemptNo: number; status: string; submittedAt: string; result: AttemptResult;
  sections: AttemptResult["sectionScores"];
  subjects: (AttemptResult["subjectBreakdown"][number] & { name: string })[];
  chapters: (AttemptResult["chapterBreakdown"][number] & { name: string; subject: string })[];
  showAnswers: boolean; policyNote: string | null; passingPercent: number | null;
  questions: {
    number: number; key: string; text: string; image: string | null; status: "correct" | "incorrect" | "unanswered"; marks: number;
    options: { id: string; text: string; image: string | null; chosen: boolean; correct: boolean | null }[]; explanation: string | null;
  }[];
};

export async function resultView(studentId: string, attemptId: string, now = new Date()): Promise<ResultView | { inProgress: true }> {
  const { attempt, test } = await loadAttempt(studentId, attemptId, now);
  if (attempt.status === "in_progress" || !attempt.result) return { inProgress: true };
  const result = attempt.result as AttemptResult;
  const show = answersVisible(test, now);
  const [subjects, chapters] = await Promise.all([
    Subject.find({ _id: { $in: result.subjectBreakdown.map((s) => s.subjectId) } }, { name: 1 }).lean(),
    Chapter.find({ _id: { $in: result.chapterBreakdown.map((c) => c.chapterId) } }, { name: 1 }).lean(),
  ]);
  const sn = new Map(subjects.map((s) => [s._id.toString(), s.name]));
  const cn = new Map(chapters.map((c) => [c._id.toString(), c.name]));
  const items = new Map(test.sections.flatMap((s) => s.questions.map((q) => [q.key, q] as const)));
  const outcomes = new Map(result.questions.map((q) => [q.key, q]));
  const skip = skipOptions(test);
  const questions: ResultView["questions"] = [];
  for (const o of attempt.order) {
    const snap = items.get(o.questionKey)?.snapshot;
    const out = outcomes.get(o.questionKey);
    if (!snap || !out) continue;
    const byId = new Map([...snap.options, ...skip].map((x) => [x.id, x]));
    questions.push({
      number: questions.length + 1,
      key: o.questionKey,
      text: snap.text,
      image: snap.image ?? null,
      status: out.status,
      marks: out.marks,
      options: o.options.map((id) => byId.get(id)).filter((x): x is NonNullable<typeof x> => Boolean(x)).map((x) => ({
        id: x.id, text: x.text ?? "", image: x.image ?? null, chosen: out.selectedOptionId === x.id, correct: show ? x.id === snap.correctOptionId : null,
      })),
      explanation: show ? snap.explanation || null : null,
    });
  }
  return {
    attemptId: attempt._id.toString(),
    testId: test._id.toString(),
    title: test.title,
    attemptNo: attempt.attemptNo,
    status: attempt.status,
    submittedAt: (attempt.submittedAt ?? attempt.deadline).toISOString(),
    result,
    sections: result.sectionScores,
    subjects: result.subjectBreakdown.map((s) => ({ ...s, name: sn.get(s.subjectId) ?? "Subject" })),
    chapters: result.chapterBreakdown.map((c) => ({ ...c, name: cn.get(c.chapterId) ?? "Chapter", subject: sn.get(c.subjectId) ?? "" })),
    showAnswers: show,
    policyNote: answersPolicyNote(test, now),
    passingPercent: test.passingPercent ?? null,
    // Only what the student saw and chose; outcomes ("correct"/"incorrect") are always shown with the score.
    questions,
  };
}

// ---------- Student lists ----------

export type StudentTestState = "upcoming" | "open" | "in_progress" | "done" | "ended" | "closed";
export type StudentTestRow = {
  id: string; title: string; typeLabel: string; durationMin: number; questions: number; maxScore: number; isFree: boolean;
  area: TestArea; typeGroup: TypeGroupKey; batches: string[];
  windowStart: string | null; windowEnd: string | null; state: StudentTestState; attemptsUsed: number; maxAttempts: number;
  inProgressId: string | null; latest: { attemptId: string; score: number; maxScore: number; percent: number } | null;
};

const SUMMARY_FIELDS = { "sections.questions.snapshot": 0 } as const;

function stateOf(t: LeanTest, attempts: LeanAttempt[], now: Date): StudentTestState {
  if (attempts.some((a) => a.status === "in_progress" && now.getTime() <= a.deadline.getTime())) return "in_progress";
  if (t.status === "closed") return "closed";
  if (t.windowEnd && now >= t.windowEnd) return "ended";
  if (attempts.length >= t.maxAttempts) return "done";
  if (t.windowStart && now < t.windowStart) return "upcoming";
  return "open";
}

/** Published tests for the student's active batches and free tests, plus any closed test they've taken. */
export async function listStudentTests(studentId: string, now = new Date()): Promise<StudentTestRow[]> {
  await connectDB();
  const batches = await testBatchIds(studentId, now);
  const taken: Types.ObjectId[] = await Attempt.distinct("test", { student: studentId });
  const tests = await Test.find(
    { $or: [{ status: "published", $or: [{ batches: { $in: batches } }, { isFree: true }] }, { _id: { $in: taken }, status: { $ne: "draft" } }] },
    SUMMARY_FIELDS,
  ).sort({ windowStart: 1, createdAt: -1 }).limit(300).lean<LeanTest[]>();
  const attempts = await Attempt.find({ student: studentId, test: { $in: tests.map((t) => t._id) } }, { order: 0, answers: 0, "result.questions": 0 }).sort({ attemptNo: 1 }).lean<LeanAttempt[]>();
  const byTest = new Map<string, LeanAttempt[]>();
  for (const a of attempts) byTest.set(a.test.toString(), [...(byTest.get(a.test.toString()) ?? []), a]);
  return tests.map((t) => {
    const mine = byTest.get(t._id.toString()) ?? [];
    const finished = mine.filter((a) => a.result);
    const last = finished.at(-1);
    const r = last?.result as AttemptResult | undefined;
    const open = mine.find((a) => a.status === "in_progress" && now.getTime() <= a.deadline.getTime());
    return {
      id: t._id.toString(), title: t.title, typeLabel: TEST_TYPE_LABELS[t.type], durationMin: t.durationMin, questions: totalQuestions(t), maxScore: maxScore(t), isFree: t.isFree,
      area: areaOf(t), typeGroup: typeGroupOf(t.type), batches: t.batches.map(String),
      windowStart: t.windowStart?.toISOString() ?? null, windowEnd: t.windowEnd?.toISOString() ?? null, state: stateOf(t, mine, now),
      attemptsUsed: mine.length, maxAttempts: t.maxAttempts, inProgressId: open?._id.toString() ?? null,
      latest: last && r ? { attemptId: last._id.toString(), score: r.score, maxScore: r.maxScore, percent: r.percent } : null,
    };
  });
}

export type TestIntro = StudentTestRow & {
  instructions: string; skipOption: boolean; sections: { name: string; count: number; marksPerQuestion: number; negativeMarks: number; blankMarks: number }[];
  canStart: boolean; blockedReason: string | null;
  attempts: { id: string; attemptNo: number; status: string; score: number | null; maxScore: number | null; percent: number | null; submittedAt: string | null }[];
};

const BLOCKED: Record<string, string> = {
  forbidden: "This test is for students enrolled in its course or test series.",
  closed: "This test is closed.",
  not_open: "This test hasn't opened yet.",
  ended: "The window for this test has ended.",
  no_attempts_left: "You've used all your attempts.",
  not_found: "This test isn't available.",
};

export async function testIntro(studentId: string, testId: string, now = new Date()): Promise<TestIntro | null> {
  if (!mongoose.isValidObjectId(testId)) return null;
  await connectDB();
  const t = await Test.findById(testId, SUMMARY_FIELDS).lean<LeanTest>();
  if (!t || t.status === "draft") return null;
  const e = await eligibility(studentId, t, now);
  if (!e.ok && e.reason === "forbidden" && e.used === 0) return null; // not theirs: don't reveal it
  const rows = await listStudentTests(studentId, now);
  const row = rows.find((r) => r.id === testId) ?? null;
  if (!row) return null;
  const attempts = await Attempt.find({ test: t._id, student: studentId }, { order: 0, answers: 0, "result.questions": 0 }).sort({ attemptNo: -1 }).lean<LeanAttempt[]>();
  return {
    ...row,
    instructions: t.instructions ?? "",
    skipOption: Boolean(t.skipOption),
    sections: t.sections.map((s) => ({ name: s.name, count: s.questions.length, marksPerQuestion: s.marksPerQuestion, negativeMarks: s.negativeMarks, blankMarks: s.blankMarks ?? 0 })),
    canStart: row.state === "in_progress" || e.ok,
    blockedReason: row.state === "in_progress" || e.ok ? null : BLOCKED[e.reason] ?? null,
    attempts: attempts.map((a) => {
      const r = a.result as AttemptResult | null;
      return { id: a._id.toString(), attemptNo: a.attemptNo, status: a.status, score: r?.score ?? null, maxScore: r?.maxScore ?? null, percent: r?.percent ?? null, submittedAt: a.submittedAt?.toISOString() ?? null };
    }),
  };
}

// ---------- Staff results ----------

export type StaffResults = {
  test: { id: string; title: string; area: TestArea; status: string; maxScore: number; questions: number };
  stats: { attempted: number; average: number | null; highest: number | null; lowest: number | null; inProgress: number };
  rows: { attemptId: string; student: string; email: string; attemptNo: number; status: string; score: number | null; percent: number | null; timeTakenSec: number | null; submittedAt: string | null; batch: string }[];
};

export async function testResultsForStaff(actor: Actor, testId: string): Promise<StaffResults | null> {
  if (!mongoose.isValidObjectId(testId)) return null;
  await connectDB();
  const t = await Test.findById(testId, SUMMARY_FIELDS).lean<LeanTest>();
  if (!t || !canViewTest(actor, t, await batchScope(actor))) return null;
  const attempts = await Attempt.find({ test: t._id }, { order: 0, answers: 0, "result.questions": 0 }).sort({ submittedAt: -1, createdAt: -1 }).limit(2000).lean<LeanAttempt[]>();
  const students = attempts.map((a) => a.student);
  const [names, emails, enrolments] = await Promise.all([
    userNames(students),
    mongoose.connection.db!.collection("users").find({ _id: { $in: students } }, { projection: { email: 1 } }).toArray(),
    mongoose.connection.db!.collection("enrolments").find({ student: { $in: students }, ...(await enrolmentsForTestBatches(t.batches)) }, { projection: { student: 1, batch: 1 } }).toArray(),
  ]);
  const email = new Map(emails.map((u) => [u._id.toString(), u.email as string]));
  const labels = await batchLabels(enrolments.map((e) => e.batch as Types.ObjectId));
  const batchOf = new Map(enrolments.map((e) => [(e.student as Types.ObjectId).toString(), labels.get((e.batch as Types.ObjectId).toString()) ?? ""]));
  const done = attempts.filter((a) => a.result).map((a) => (a.result as AttemptResult).score);
  const round2 = (n: number) => Math.round(n * 100) / 100;
  return {
    test: { id: t._id.toString(), title: t.title, area: areaOf(t), status: t.status, maxScore: maxScore(t), questions: totalQuestions(t) },
    stats: {
      attempted: done.length,
      average: done.length ? round2(done.reduce((a, b) => a + b, 0) / done.length) : null,
      highest: done.length ? Math.max(...done) : null,
      lowest: done.length ? Math.min(...done) : null,
      inProgress: attempts.length - done.length,
    },
    rows: attempts.map((a) => {
      const r = a.result as AttemptResult | null;
      const sid = a.student.toString();
      return {
        attemptId: a._id.toString(), student: names.get(sid) ?? "Student", email: email.get(sid) ?? "", attemptNo: a.attemptNo, status: a.status,
        score: r?.score ?? null, percent: r?.percent ?? null, timeTakenSec: r?.timeTakenSec ?? null, submittedAt: a.submittedAt?.toISOString() ?? null, batch: batchOf.get(sid) ?? (t.isFree ? "Free test" : ""),
      };
    }),
  };
}
