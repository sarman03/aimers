import mongoose from "mongoose";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { clearTestDB, startTestDB, stopTestDB } from "../helpers/db";
import { examWorld } from "../helpers/exams";
import { Attempt, Enrolment, Test } from "@/lib/db/models";
import { saveAnswer, startAttempt, submitAttempt } from "@/lib/exams/attempts";
import { addQuestions, createTest, publishTest, setTestClosed } from "@/lib/exams/builder";
import { batchCsv, batchReport, readReportOptions, reportBatches } from "@/lib/reports/batch";
import { staffOverview } from "@/lib/reports/overview";
import { studentPerformance } from "@/lib/reports/student";

beforeAll(startTestDB);
afterAll(stopTestDB);
beforeEach(clearTestDB);

type Pick = "right" | "wrong" | null;

/** Takes a test, answering its questions in order with the given picks, and submits. */
async function take(studentId: string, testId: string, picks: Pick[]) {
  const { attemptId } = await startAttempt(studentId, testId);
  const t = (await Test.findById(testId).lean())!;
  const items = t.sections.flatMap((s) => s.questions);
  for (const [i, p] of picks.entries()) {
    if (!p) continue;
    const snap = items[i].snapshot!;
    const choice = p === "right" ? snap.correctOptionId : snap.options.find((o) => o.id !== snap.correctOptionId)!.id;
    await saveAnswer(studentId, attemptId, items[i].key, { selectedOptionId: choice, markedForReview: false });
  }
  await submitAttempt(studentId, attemptId);
  return attemptId;
}

async function world() {
  const w = await examWorld();
  const ravi = { id: (await mongoose.connection.db!.collection("users").insertOne({ email: "r@x.com", name: "Ravi", role: "student" })).insertedId.toString() };
  await Enrolment.create({ student: ravi.id, course: w.course._id, batch: w.a._id, validFrom: new Date(), validUntil: new Date(Date.now() + 86_400_000), source: "offline" });

  const t1 = await createTest(w.details({ title: "Cell test", maxAttempts: 2 }), w.admin);
  const cellQs = [await w.q(), await w.q(), await w.q(), await w.q()];
  await addQuestions(t1, (await Test.findById(t1).lean())!.sections[0].key, cellQs, w.admin);
  await publishTest(t1, w.admin);

  const t2 = await createTest(w.details({ title: "Genetics test" }), w.admin);
  const genQs = [await w.q({ chapter: w.genetics._id }), await w.q({ chapter: w.genetics._id })];
  await addQuestions(t2, (await Test.findById(t2).lean())!.sections[0].key, genQs, w.admin);
  await publishTest(t2, w.admin);
  // Make the Genetics test come second, then close it.
  await Test.updateOne({ _id: t2 }, { $set: { publishedAt: new Date(Date.now() + 1000) } });

  await take(w.student.id, t1, ["right", "right", "right", "wrong"]); // 75%
  await take(w.student.id, t1, ["right", "right", "right", "right"]); // retake: 100%, not used in batch reports
  await take(ravi.id, t1, ["right", null, null, null]); // 25%
  await take(w.student.id, t2, ["right", "right"]); // 100%; Ravi misses it
  await setTestClosed(t2, true, w.admin);
  return { ...w, ravi, t1, t2 };
}

describe("batch report", () => {
  it("summarises each test from first attempts, flags students and limits teachers to their batches", async () => {
    const w = await world();
    const r = (await batchReport(w.teacher, w.a._id.toString(), { lastN: 3, below: 40 }))!;
    expect(r.batch.label).toBe("Crash: Morning");
    expect(r.students.map((s) => [s.name, s.status])).toEqual([["Ravi", "Active"], ["Sia", "Active"]]);
    expect(r.tests.map((t) => t.title)).toEqual(["Cell test", "Genetics test"]);
    const [cell, gen] = r.tests;
    expect(cell).toMatchObject({ attempted: 2, eligible: 2, averagePercent: 50, highestPercent: 75, lowestPercent: 25, maxScore: 4, questions: 4 });
    expect(cell.distribution[2].count).toBe(1);
    expect(cell.distribution[7].count).toBe(1);
    expect(gen).toMatchObject({ attempted: 1, averagePercent: 100, status: "closed" });

    expect(r.subjects).toEqual([expect.objectContaining({ name: "Biology", correct: 6, incorrect: 1, unanswered: 3, accuracy: 85.71, answered: 7 })]);
    expect(r.chapters.map((c) => [c.name, c.subject, c.accuracy])).toEqual([["Cell", "Biology", 80], ["Genetics", "Biology", 100]]);

    // Ravi: 25% and a missed (closed) test counted as 0 → 12.5%.
    expect(r.needsAttention).toEqual([expect.objectContaining({ name: "Ravi", average: 12.5, counted: 2, missed: 1 })]);
    expect(r.attentionTests.map((t) => t.title)).toEqual(["Genetics test", "Cell test"]);
    const strict = (await batchReport(w.admin, w.a._id.toString(), { lastN: 1, below: 100 }))!;
    expect(strict.needsAttention.map((n) => [n.name, n.average])).toEqual([["Ravi", 0]]); // Sia scored 100 on the last test

    expect(r.matrix.map((m) => [m.student.name, m.percents, m.average])).toEqual([["Ravi", [25, null], 25], ["Sia", [75, 100], 87.5]]);
    const csv = batchCsv(r).split("\r\n");
    expect(csv[0]).toBe('"Student","Email","Enrolment","Cell test (%)","Genetics test (%)","Average (%)","Classes present","Classes late","Classes absent","Attendance (%)"');
    expect(csv[1]).toBe('"Ravi","r@x.com","Active","25","","25","","","",""');

    expect(await batchReport(w.teacher, w.b._id.toString(), { lastN: 3, below: 40 })).toBeNull();
    expect(await batchReport(w.teacher2, w.a._id.toString(), { lastN: 3, below: 40 })).toBeNull();
    expect(await batchReport(w.admin, "nope", { lastN: 3, below: 40 })).toBeNull();
    expect(await reportBatches(w.teacher)).toEqual([{ id: w.a._id.toString(), label: "Crash: Morning", students: 2, tests: 2 }]);
    expect((await reportBatches(w.admin)).map((b) => [b.label, b.students, b.tests])).toEqual([["Crash: Evening", 1, 0], ["Crash: Morning", 2, 2]]);
  });

  it("does not count a missed test that can still be taken, and reads options safely", async () => {
    const w = await world();
    await Test.updateOne({ _id: w.t2 }, { $set: { status: "published" } }); // reopened: Ravi can still take it
    const r = (await batchReport(w.admin, w.a._id.toString(), { lastN: 3, below: 40 }))!;
    expect(r.needsAttention).toEqual([expect.objectContaining({ name: "Ravi", average: 25, counted: 1, missed: 0 })]);
    expect(readReportOptions({ n: "50", below: "-3" })).toEqual({ lastN: 10, below: 0 });
    expect(readReportOptions({ n: "x" })).toEqual({ lastN: 3, below: 40 });
  });
});

describe("student performance", () => {
  it("uses every finished attempt", async () => {
    const w = await world();
    const p = await studentPerformance(w.student.id);
    expect(p).toMatchObject({ attempts: 3, testsTaken: 2, bestPercent: 100, latestPercent: 100, averagePercent: 91.67 });
    expect(p.timeline.map((t) => [t.title, t.percent])).toEqual([["Cell test", 75], ["Cell test", 100], ["Genetics test", 100]]);
    expect(p.subjects).toEqual([expect.objectContaining({ name: "Biology", correct: 9, incorrect: 1, accuracy: 90 })]);
    expect(p.chapters.map((c) => [c.name, c.accuracy, c.answered])).toEqual([["Cell", 87.5, 8], ["Genetics", 100, 2]]);
    expect(p.weakest[0].name).toBe("Cell");
    expect(p.results[0]).toMatchObject({ title: "Genetics test", percent: 100 });
    expect(await studentPerformance(w.other.id)).toMatchObject({ attempts: 0, averagePercent: null, timeline: [] });
    expect(await Attempt.countDocuments({ status: "in_progress" })).toBe(0);
  });
});

describe("staff overview", () => {
  it("lists open tests and recent results within scope", async () => {
    const w = await world();
    const o = await staffOverview(w.teacher);
    expect(o.upcoming.map((t) => [t.title, t.open])).toEqual([["Cell test", true]]);
    expect(o.recent.map((t) => [t.title, t.attempted, t.averagePercent])).toEqual([["Genetics test", 1, 100], ["Cell test", 2, 50]]);
    expect(o).toMatchObject({ published: 1, drafts: 0 });
    const none = await staffOverview(w.teacher2);
    expect(none).toMatchObject({ upcoming: [], recent: [], published: 0 });
  });
});
