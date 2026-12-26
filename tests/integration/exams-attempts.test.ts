import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { examWorld } from "../helpers/exams";
import { Attempt, Enrolment, Test } from "@/lib/db/models";
import { AttemptError, saveAnswer, startAttempt, submitAttempt, sweepExpiredAttempts } from "@/lib/exams/attempts";
import { addQuestions, addSection, createTest, publishTest, releaseAnswers, setTestClosed } from "@/lib/exams/builder";
import type { TestDetailsInput } from "@/lib/exams/schema";
import { attemptState, examPayload, listStudentTests, resultView, testIntro, testResultsForStaff } from "@/lib/exams/views";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

const MIN = 60_000;

async function published(over: Partial<TestDetailsInput> = {}, questions = 3) {
  const w = await examWorld();
  const id = await createTest(w.details(over), w.admin);
  const t = (await Test.findById(id).lean())!;
  const qs = [];
  for (let i = 0; i < questions; i++) qs.push(await w.q());
  await addQuestions(id, t.sections[0].key, qs, w.admin);
  await addSection(id, { name: "Chemistry", marksPerQuestion: 2, negativeMarks: 0.5 }, w.admin);
  const t2 = (await Test.findById(id).lean())!;
  await addQuestions(id, t2.sections[1].key, [await w.q({ subject: w.chem._id, chapter: null })], w.admin);
  // Window dates in the details are India-time strings; tests that need a live window set it directly.
  await publishTest(id, w.admin);
  return { w, id };
}

const code = (p: Promise<unknown>) => p.then(() => "ok", (e: AttemptError) => e.code);

describe("starting", () => {
  it("checks enrolment, free tests, window and attempts left", async () => {
    const { w, id } = await published({ maxAttempts: 2 });
    expect(await code(startAttempt(w.other.id, id))).toBe("forbidden");
    await Test.updateOne({ _id: id }, { $set: { isFree: true } });
    expect(await code(startAttempt(w.other.id, id))).toBe("ok");
    await Test.updateOne({ _id: id }, { $set: { isFree: false, windowStart: new Date(Date.now() + MIN), windowEnd: new Date(Date.now() + 90 * MIN) } });
    expect(await code(startAttempt(w.student.id, id))).toBe("not_open");
    await Test.updateOne({ _id: id }, { $set: { windowStart: new Date(Date.now() - 90 * MIN), windowEnd: new Date(Date.now() - MIN) } });
    expect(await code(startAttempt(w.student.id, id))).toBe("ended");
    await Test.updateOne({ _id: id }, { $set: { windowStart: null, windowEnd: null } });

    const first = await startAttempt(w.student.id, id);
    expect(first.resumed).toBe(false);
    expect(await startAttempt(w.student.id, id)).toEqual({ attemptId: first.attemptId, resumed: true });
    await submitAttempt(w.student.id, first.attemptId);
    const second = await startAttempt(w.student.id, id);
    expect((await Attempt.findById(second.attemptId).lean())!.attemptNo).toBe(2);
    await submitAttempt(w.student.id, second.attemptId);
    expect(await code(startAttempt(w.student.id, id))).toBe("no_attempts_left");

    await Enrolment.updateOne({ student: w.student.id }, { $set: { status: "suspended" } });
    expect(await code(startAttempt(w.student.id, id))).toBe("forbidden");
  });

  it("makes one attempt from simultaneous starts, and caps the deadline at the window end", async () => {
    const { w, id } = await published();
    const end = new Date(Date.now() + 10 * MIN);
    await Test.updateOne({ _id: id }, { $set: { windowStart: new Date(Date.now() - MIN), windowEnd: end } });
    const results = await Promise.all([startAttempt(w.student.id, id), startAttempt(w.student.id, id), startAttempt(w.student.id, id)]);
    expect(new Set(results.map((r) => r.attemptId)).size).toBe(1);
    expect(await Attempt.countDocuments()).toBe(1);
    expect((await Attempt.findOne().lean())!.deadline.getTime()).toBe(end.getTime()); // 30 min test, 10 min left in the window
  });

  it("shuffles per attempt when asked and never sends answers", async () => {
    const { w, id } = await published({ shuffleQuestions: true, shuffleOptions: true }, 12);
    const { attemptId } = await startAttempt(w.student.id, id);
    const a = (await Attempt.findById(attemptId).lean())!;
    const t = (await Test.findById(id).lean())!;
    expect(a.order).toHaveLength(13);
    expect(a.order.slice(0, 12).map((o) => o.questionKey).sort()).toEqual(t.sections[0].questions.map((q) => q.key).sort());
    expect(a.order[12].questionKey).toBe(t.sections[1].questions[0].key); // sections keep their order
    const payload = examPayload(a, t);
    const json = JSON.stringify(payload);
    expect(json).not.toContain("correctOptionId");
    expect(json).not.toContain("Because");
    expect(payload.questions[0].options.map((o) => o.id)).toEqual(a.order[0].options);
    expect(payload.questions.map((q) => q.number)).toEqual(Array.from({ length: 13 }, (_, i) => i + 1));
  });
});

describe("answering and submitting", () => {
  it("saves repeat-safely, validates options and refuses late saves", async () => {
    const { w, id } = await published();
    const { attemptId } = await startAttempt(w.student.id, id);
    const a = (await Attempt.findById(attemptId).lean())!;
    const [k1, k2] = [a.order[0].questionKey, a.order[1].questionKey];
    const right = (await Test.findById(id).lean())!.sections[0].questions.find((q) => q.key === k1)!.snapshot!.correctOptionId;
    await saveAnswer(w.student.id, attemptId, k1, { selectedOptionId: right, markedForReview: false });
    await saveAnswer(w.student.id, attemptId, k1, { selectedOptionId: right, markedForReview: false });
    await saveAnswer(w.student.id, attemptId, k2, { selectedOptionId: null, markedForReview: true });
    expect(await code(saveAnswer(w.student.id, attemptId, k2, { selectedOptionId: a.order[0].options[0], markedForReview: false }))).toBe("invalid");
    expect(await code(saveAnswer(w.student.id, attemptId, "nope", { selectedOptionId: null, markedForReview: false }))).toBe("invalid");
    expect(await code(saveAnswer(w.other.id, attemptId, k1, { selectedOptionId: null, markedForReview: false }))).toBe("not_found");

    const state = await attemptState(w.student.id, attemptId);
    expect(state.finished).toBe(false);
    if (!state.finished) expect(state.payload.answers[k2]).toEqual({ selectedOptionId: null, markedForReview: true });

    // Inside the 15 s grace: still saved. After it: refused, and the attempt is auto-submitted.
    const deadline = a.deadline.getTime();
    await saveAnswer(w.student.id, attemptId, k2, { selectedOptionId: a.order[1].options[0], markedForReview: false }, new Date(deadline + 10_000));
    expect(await code(saveAnswer(w.student.id, attemptId, k2, { selectedOptionId: null, markedForReview: false }, new Date(deadline + 16_000)))).toBe("finished");
    const done = (await Attempt.findById(attemptId).lean())!;
    expect(done.status).toBe("auto_submitted");
    expect(done.submittedAt!.getTime()).toBe(deadline);
    expect(done.result).toMatchObject({ correct: 1, total: 4 });
  });

  it("evaluates once however many times it is submitted", async () => {
    const { w, id } = await published();
    const { attemptId } = await startAttempt(w.student.id, id);
    const [r1, r2] = await Promise.all([submitAttempt(w.student.id, attemptId), submitAttempt(w.student.id, attemptId)]);
    expect(r1.result).toEqual(r2.result);
    expect(r1.status).toBe("submitted");
    const r3 = await submitAttempt(w.student.id, attemptId);
    expect(r3.result).toEqual(r1.result);
    expect(r1.result).toMatchObject({ unanswered: 4, score: 0, maxScore: 5 });
    expect(await code(saveAnswer(w.student.id, attemptId, "x", { selectedOptionId: null, markedForReview: false }))).toBe("finished");
  });

  it("finalises expired attempts when read and in the sweep", async () => {
    const { w, id } = await published();
    const { attemptId } = await startAttempt(w.student.id, id);
    await Attempt.updateOne({ _id: attemptId }, { $set: { deadline: new Date(Date.now() - 30_000) } });
    expect(await attemptState(w.student.id, attemptId)).toEqual({ finished: true, attemptId });

    await Test.updateOne({ _id: id }, { $set: { maxAttempts: 5 } });
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) {
      const { attemptId: a } = await startAttempt(w.student.id, id);
      await Attempt.updateOne({ _id: a }, { $set: { deadline: new Date(Date.now() - 5 * MIN) } });
      ids.push(a);
      // Starting again finalises the expired one and opens the next.
    }
    expect(await sweepExpiredAttempts(new Date(), 200)).toBe(1); // the first two were finalised by the next start
    expect(await Attempt.countDocuments({ status: "in_progress" })).toBe(0);
    expect(await Attempt.countDocuments({ status: "auto_submitted", result: { $ne: null } })).toBe(4);
    expect(await sweepExpiredAttempts()).toBe(0);
  });
});

describe("option E and blank questions", () => {
  it("puts skip last, scores it 0, and takes blank marks the same way on submit and time-out", async () => {
    const { w, id } = await published({ skipOption: true, shuffleOptions: true, maxAttempts: 2 });
    await Test.updateOne({ _id: id }, { $set: { "sections.0.blankMarks": 0.25 } });
    for (const timeOut of [false, true]) {
      const { attemptId } = await startAttempt(w.student.id, id);
      const a = (await Attempt.findById(attemptId).lean())!;
      const t = (await Test.findById(id).lean())!;
      for (const o of a.order) expect([o.options.length, o.options.indexOf("skip")]).toEqual([5, 4]);
      const payload = examPayload(a, t);
      expect(payload.skipOption).toBe(true);
      expect(payload.questions[0].options[4]).toEqual({ id: "skip", text: "I don't know / skip", image: null });

      await saveAnswer(w.student.id, attemptId, a.order[0].questionKey, { selectedOptionId: "skip", markedForReview: false });
      if (timeOut) await Attempt.updateOne({ _id: attemptId }, { $set: { deadline: new Date(Date.now() - MIN) } });
      else await submitAttempt(w.student.id, attemptId);
      const r = await resultView(w.student.id, attemptId);
      if ("inProgress" in r) throw new Error("expected a result");
      expect(r.status).toBe(timeOut ? "auto_submitted" : "submitted");
      // Skipped 0, two Biology blanks -0.25 each, the Chemistry blank 0.
      expect(r.result).toMatchObject({ correct: 0, incorrect: 0, unanswered: 4, score: -0.5 });
      expect(r.questions[0]).toMatchObject({ status: "unanswered", marks: 0 });
      expect(r.questions[0].options[4]).toMatchObject({ id: "skip", chosen: true, correct: false });
    }
  });

  it("refuses skip on an ordinary test", async () => {
    const { w, id } = await published();
    const { attemptId } = await startAttempt(w.student.id, id);
    const a = (await Attempt.findById(attemptId).lean())!;
    expect(await code(saveAnswer(w.student.id, attemptId, a.order[0].questionKey, { selectedOptionId: "skip", markedForReview: false }))).toBe("invalid");
  });
});

describe("results and lists", () => {
  it("hides answers until the policy allows", async () => {
    const { w, id } = await published({ showAnswers: "manual" });
    const { attemptId } = await startAttempt(w.student.id, id);
    await submitAttempt(w.student.id, attemptId);
    let r = await resultView(w.student.id, attemptId);
    if ("inProgress" in r) throw new Error("expected a result");
    expect(r.showAnswers).toBe(false);
    expect(r.policyNote).toContain("teacher releases them");
    expect(r.questions[0].options.every((o) => o.correct === null)).toBe(true);
    expect(r.questions[0].explanation).toBeNull();
    expect(r.subjects.map((s) => s.name).sort()).toEqual(["Biology", "Chemistry"]);
    expect(r.chapters.map((c) => c.name)).toEqual(["Cell"]);

    await releaseAnswers(id, w.admin);
    r = (await resultView(w.student.id, attemptId)) as Exclude<typeof r, { inProgress: true }>;
    expect(r.showAnswers).toBe(true);
    expect(r.questions[0].options.filter((o) => o.correct)).toHaveLength(1);
    expect(r.questions[0].explanation).toMatch(/^Because/);

    await Test.updateOne({ _id: id }, { $set: { "resultPolicy.showAnswers": "after_window", windowEnd: new Date(Date.now() + MIN) } });
    expect(((await resultView(w.student.id, attemptId)) as { showAnswers: boolean }).showAnswers).toBe(false);
    expect(((await resultView(w.student.id, attemptId, new Date(Date.now() + 2 * MIN))) as { showAnswers: boolean }).showAnswers).toBe(true);
  });

  it("lists tests with their state for the student, and results for staff", async () => {
    const { w, id } = await published({ maxAttempts: 1 });
    let rows = await listStudentTests(w.student.id);
    expect(rows.map((r) => [r.title, r.state, r.questions, r.maxScore])).toEqual([["Cell test", "open", 4, 5]]);
    expect(await listStudentTests(w.other.id)).toEqual([]);
    expect(await testIntro(w.other.id, id)).toBeNull();

    const { attemptId } = await startAttempt(w.student.id, id);
    rows = await listStudentTests(w.student.id);
    expect(rows[0]).toMatchObject({ state: "in_progress", inProgressId: attemptId });
    await submitAttempt(w.student.id, attemptId);
    rows = await listStudentTests(w.student.id);
    expect(rows[0]).toMatchObject({ state: "done", attemptsUsed: 1, latest: { attemptId, score: 0, maxScore: 5 } });
    const intro = (await testIntro(w.student.id, id))!;
    expect(intro).toMatchObject({ canStart: false, blockedReason: "You've used all your attempts." });
    expect(intro.sections).toEqual([{ name: "Section 1", count: 3, marksPerQuestion: 1, negativeMarks: 0, blankMarks: 0 }, { name: "Chemistry", count: 1, marksPerQuestion: 2, negativeMarks: 0.5, blankMarks: 0 }]);

    await setTestClosed(id, true, w.admin);
    expect((await listStudentTests(w.student.id))[0].state).toBe("closed");

    const staff = (await testResultsForStaff(w.admin, id))!;
    expect(staff.stats).toEqual({ attempted: 1, average: 0, highest: 0, lowest: 0, inProgress: 0 });
    expect(staff.rows[0]).toMatchObject({ student: "Sia", email: "s@x.com", attemptNo: 1, status: "submitted", batch: "Crash: Morning" });
    expect(await testResultsForStaff(w.teacher2, id)).toBeNull();
    expect(await testResultsForStaff(w.teacher, id)).not.toBeNull();
  });
});

describe("scheduler route", () => {
  it("needs the shared secret", async () => {
    const { POST } = await import("@/app/api/cron/tick/route");
    const call = (auth?: string) => POST(new Request("http://x/api/cron/tick", { method: "POST", headers: auth ? { authorization: auth } : {} }));
    const saved = process.env.CRON_SECRET;
    // The tick also writes tonight's backup: keep it out of the project folder.
    process.env.LOCAL_STORAGE_DIR = await mkdtemp(path.join(tmpdir(), "aimers-tick-"));
    try {
      delete process.env.CRON_SECRET;
      expect((await call("Bearer x")).status).toBe(503);
      process.env.CRON_SECRET = "s3cret-value";
      expect((await call()).status).toBe(401);
      expect((await call("Bearer wrong-value")).status).toBe(401);
      const ok = await call("Bearer s3cret-value");
      expect(ok.status).toBe(200);
      expect(await ok.json()).toMatchObject({ finalised: 0, backup: { collection: "users" }, emails: { sent: 0, failed: 0, capped: false }, errors: [] });
    } finally {
      if (saved === undefined) delete process.env.CRON_SECRET;
      else process.env.CRON_SECRET = saved;
    }
  });
});
