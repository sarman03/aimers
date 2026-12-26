import { randomInt } from "node:crypto";
import mongoose, { type Types } from "mongoose";
import { connectDB } from "@/lib/db/connect";
import { Attempt, Test, type AttemptDoc, type TestDoc } from "@/lib/db/models";
import { testBatchIds } from "./access";
import { evaluate, type AttemptResult } from "./evaluate";
import { SAVE_GRACE_MS } from "./labels";
import { SKIP_ID } from "./skip";

export type LeanTest = TestDoc & { _id: Types.ObjectId };
export type LeanAttempt = AttemptDoc & { _id: Types.ObjectId };

export type AttemptErrorCode = "not_found" | "forbidden" | "closed" | "not_open" | "ended" | "no_attempts_left" | "finished" | "invalid";
export class AttemptError extends Error {
  constructor(public code: AttemptErrorCode, message: string, public status = 400) {
    super(message);
  }
}

const MESSAGES: Record<Exclude<AttemptErrorCode, "invalid">, [string, number]> = {
  not_found: ["This test isn't available.", 404],
  forbidden: ["This test is for students enrolled in its course or test series.", 403],
  closed: ["This test is closed.", 409],
  not_open: ["This test hasn't opened yet.", 409],
  ended: ["The window for this test has ended.", 409],
  no_attempts_left: ["You've used all your attempts for this test.", 409],
  finished: ["This attempt has already been submitted.", 409],
};
const fail = (code: Exclude<AttemptErrorCode, "invalid">) => new AttemptError(code, MESSAGES[code][0], MESSAGES[code][1]);

function shuffle<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export type Eligibility =
  | { ok: true; used: number; left: number }
  | { ok: false; reason: Exclude<AttemptErrorCode, "invalid" | "finished">; used: number; left: number };

/** Can this student start a new attempt now? (An attempt already in progress is resumed before this is asked.) */
export async function eligibility(studentId: string, test: LeanTest, now = new Date()): Promise<Eligibility> {
  const used = await Attempt.countDocuments({ test: test._id, student: studentId });
  const left = Math.max(0, test.maxAttempts - used);
  const no = (reason: Exclude<AttemptErrorCode, "invalid" | "finished">): Eligibility => ({ ok: false, reason, used, left });
  if (test.status === "draft") return no("not_found");
  if (!test.isFree) {
    const mine = new Set((await testBatchIds(studentId, now)).map(String));
    if (!test.batches.some((b) => mine.has(b.toString()))) return no("forbidden");
  }
  if (test.status === "closed") return no("closed");
  if (test.windowStart && now < test.windowStart) return no("not_open");
  if (test.windowEnd && now >= test.windowEnd) return no("ended");
  if (left === 0) return no("no_attempts_left");
  return { ok: true, used, left };
}

/**
 * Finishes an attempt exactly once: a single atomic status change, then evaluation of the answers it froze.
 * If another request got there first, the stored result is returned (or computed from the same frozen answers).
 */
export async function finalize(attemptId: Types.ObjectId | string, now: Date, auto: boolean): Promise<LeanAttempt> {
  const current = await Attempt.findById(attemptId, { deadline: 1 }).lean();
  if (!current) throw fail("not_found");
  const submittedAt = auto ? current.deadline : now < current.deadline ? now : current.deadline;
  let a = await Attempt.findOneAndUpdate(
    { _id: attemptId, status: "in_progress" },
    { $set: { status: auto ? "auto_submitted" : "submitted", submittedAt } },
    { returnDocument: "after" },
  ).lean<LeanAttempt>();
  a ??= await Attempt.findById(attemptId).lean<LeanAttempt>();
  if (!a) throw fail("not_found");
  if (a.result) return a;
  const test = await Test.findById(a.test).lean<LeanTest>();
  if (!test) throw fail("not_found");
  const result = evaluate(test.sections.map((s) => ({ ...s, questions: s.questions.filter((q) => q.snapshot).map((q) => ({ key: q.key, snapshot: q.snapshot! })) })), a.answers.map((x) => ({ questionKey: x.questionKey, selectedOptionId: x.selectedOptionId ?? null })), {
    startedAt: a.startedAt, submittedAt: a.submittedAt ?? submittedAt, deadline: a.deadline, passingPercent: test.passingPercent,
  });
  await Attempt.updateOne({ _id: a._id, result: null }, { $set: { result } });
  return { ...a, result };
}

const expired = (a: { deadline: Date }, now: Date) => now.getTime() > a.deadline.getTime() + SAVE_GRACE_MS;

/** Every read goes through this: an in-progress attempt past its deadline is auto-submitted first. */
export async function loadAttempt(studentId: string, attemptId: string, now = new Date()): Promise<{ attempt: LeanAttempt; test: LeanTest }> {
  if (!mongoose.isValidObjectId(attemptId)) throw fail("not_found");
  await connectDB();
  let attempt = await Attempt.findOne({ _id: attemptId, student: studentId }).lean<LeanAttempt>();
  if (!attempt) throw fail("not_found");
  if (attempt.status === "in_progress" && expired(attempt, now)) attempt = await finalize(attempt._id, now, true);
  const test = await Test.findById(attempt.test).lean<LeanTest>();
  if (!test) throw fail("not_found");
  return { attempt, test };
}

/** Starts a test, or resumes the attempt already in progress. Two clicks at once still make one attempt. */
export async function startAttempt(studentId: string, testId: string, now = new Date()): Promise<{ attemptId: string; resumed: boolean }> {
  if (!mongoose.isValidObjectId(testId)) throw fail("not_found");
  await connectDB();
  const test = await Test.findById(testId).lean<LeanTest>();
  if (!test || test.status === "draft") throw fail("not_found");
  const open = await Attempt.findOne({ test: test._id, student: studentId, status: "in_progress" }, { deadline: 1 }).lean();
  if (open) {
    if (!expired(open, now)) return { attemptId: open._id.toString(), resumed: true };
    await finalize(open._id, now, true);
  }
  const e = await eligibility(studentId, test, now);
  if (!e.ok) throw fail(e.reason);

  const deadline = new Date(Math.min(now.getTime() + test.durationMin * 60_000, test.windowEnd ? test.windowEnd.getTime() : Infinity));
  const order = test.sections.flatMap((s) => {
    const items = test.shuffleQuestions ? shuffle(s.questions) : s.questions;
    return items.map((q) => {
      const ids = (q.snapshot?.options ?? []).map((o: { id: string }) => o.id);
      const shown = test.shuffleOptions ? shuffle(ids) : ids;
      return { questionKey: q.key, options: test.skipOption ? [...shown, SKIP_ID] : shown };
    });
  });
  try {
    const a = await Attempt.create({
      test: test._id, student: new mongoose.Types.ObjectId(studentId), attemptNo: e.used + 1, startedAt: now, deadline, order,
      answers: order.map((o) => ({ questionKey: o.questionKey, selectedOptionId: null, markedForReview: false, savedAt: null })),
    });
    return { attemptId: a._id.toString(), resumed: false };
  } catch (err) {
    if ((err as { code?: number }).code !== 11000) throw err;
    const again = await Attempt.findOne({ test: test._id, student: studentId, status: "in_progress" }, { _id: 1 }).lean();
    if (again) return { attemptId: again._id.toString(), resumed: true };
    throw fail("no_attempts_left");
  }
}

/** Saves one answer. Repeat-safe; refused once the attempt is finished or past its deadline (plus 15 s grace). */
export async function saveAnswer(
  studentId: string, attemptId: string, questionKey: string, input: { selectedOptionId: string | null; markedForReview: boolean }, now = new Date(),
): Promise<{ savedAt: Date }> {
  const { attempt } = await loadAttempt(studentId, attemptId, now);
  if (attempt.status !== "in_progress") throw fail("finished");
  const slot = attempt.order.find((o) => o.questionKey === questionKey);
  if (!slot) throw new AttemptError("invalid", "This question isn't part of the test.", 400);
  if (input.selectedOptionId !== null && !slot.options.includes(input.selectedOptionId)) throw new AttemptError("invalid", "That option isn't part of this question.", 400);
  const r = await Attempt.updateOne(
    { _id: attempt._id, status: "in_progress", deadline: { $gte: new Date(now.getTime() - SAVE_GRACE_MS) }, "answers.questionKey": questionKey },
    { $set: { "answers.$.selectedOptionId": input.selectedOptionId, "answers.$.markedForReview": input.markedForReview, "answers.$.savedAt": now } },
  );
  if (r.matchedCount === 0) throw fail("finished");
  return { savedAt: now };
}

export async function submitAttempt(studentId: string, attemptId: string, now = new Date()): Promise<{ attemptId: string; status: string; result: AttemptResult }> {
  const { attempt } = await loadAttempt(studentId, attemptId, now);
  const done = attempt.status === "in_progress" ? await finalize(attempt._id, now, false) : attempt.result ? attempt : await finalize(attempt._id, now, true);
  return { attemptId: done._id.toString(), status: done.status, result: done.result as AttemptResult };
}

/** For the scheduled sweep: finishes attempts whose deadline passed over a minute ago, up to `limit` at a time. */
export async function sweepExpiredAttempts(now = new Date(), limit = 200): Promise<number> {
  await connectDB();
  const due = await Attempt.find({ status: "in_progress", deadline: { $lt: new Date(now.getTime() - 60_000) } }, { _id: 1 }).limit(limit).lean();
  for (const a of due) await finalize(a._id, now, true);
  return due.length;
}
