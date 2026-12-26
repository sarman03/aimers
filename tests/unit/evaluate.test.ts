import { describe, expect, it } from "vitest";
import { evaluate, type EvalSection } from "@/lib/exams/evaluate";

const q = (key: string, correct: string, subject = "bio", chapter: string | null = "cell") => ({
  key,
  snapshot: { options: [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }], correctOptionId: correct, subject, chapter },
});
const start = new Date("2027-01-10T04:00:00Z");
const at = (sec: number) => new Date(start.getTime() + sec * 1000);

const sections: EvalSection[] = [
  { key: "s1", name: "Biology", marksPerQuestion: 4, negativeMarks: 1, questions: [q("q1", "a"), q("q2", "b"), q("q3", "c", "bio", "genetics"), q("q4", "d", "bio", null)] },
  { key: "s2", name: "Chemistry", marksPerQuestion: 2, negativeMarks: 0.5, questions: [q("q5", "a", "chem", "acids"), q("q6", "b", "chem", "acids")] },
];

describe("evaluate", () => {
  it("scores correct, incorrect and unanswered with negative marks", () => {
    const r = evaluate(sections, [
      { questionKey: "q1", selectedOptionId: "a" }, // +4
      { questionKey: "q2", selectedOptionId: "c" }, // −1
      { questionKey: "q3", selectedOptionId: null }, // 0
      { questionKey: "q5", selectedOptionId: "a" }, // +2
      { questionKey: "q6", selectedOptionId: "d" }, // −0.5
    ], { startedAt: start, submittedAt: at(754) });
    expect(r).toMatchObject({ correct: 2, incorrect: 2, unanswered: 2, total: 6, score: 4.5, maxScore: 20, percent: 22.5, passed: null, timeTakenSec: 754 });
    expect(r.sectionScores).toEqual([
      { key: "s1", name: "Biology", correct: 1, incorrect: 1, unanswered: 2, total: 4, score: 3, maxScore: 16 },
      { key: "s2", name: "Chemistry", correct: 1, incorrect: 1, unanswered: 0, total: 2, score: 1.5, maxScore: 4 },
    ]);
    expect(r.subjectBreakdown.map((s) => [s.subjectId, s.score, s.total])).toEqual([["bio", 3, 4], ["chem", 1.5, 2]]);
    expect(r.chapterBreakdown.map((c) => [c.chapterId, c.subjectId, c.correct, c.incorrect, c.unanswered])).toEqual([
      ["cell", "bio", 1, 1, 0], ["genetics", "bio", 0, 0, 1], ["acids", "chem", 1, 1, 0],
    ]);
    expect(r.questions.find((x) => x.key === "q2")).toEqual({ key: "q2", selectedOptionId: "c", status: "incorrect", marks: -1 });
  });

  it("treats unknown options and missing answers as unanswered", () => {
    const r = evaluate(sections, [{ questionKey: "q1", selectedOptionId: "zz" }, { questionKey: "nope", selectedOptionId: "a" }], { startedAt: start, submittedAt: at(10) });
    expect(r).toMatchObject({ correct: 0, incorrect: 0, unanswered: 6, score: 0, percent: 0 });
    expect(r.questions[0]).toEqual({ key: "q1", selectedOptionId: null, status: "unanswered", marks: 0 });
  });

  it("scores the skip option as unanswered, even with negative marks, and remembers it was chosen", () => {
    const r = evaluate(sections, [{ questionKey: "q1", selectedOptionId: "skip" }], { startedAt: start, submittedAt: at(1) });
    expect(r).toMatchObject({ correct: 0, incorrect: 0, unanswered: 6, score: 0 });
    expect(r.questions[0]).toEqual({ key: "q1", selectedOptionId: "skip", status: "unanswered", marks: 0 });
  });

  it("takes marks for a blank question but not for the skip option", () => {
    const s = [{ key: "s", name: "S", marksPerQuestion: 1, negativeMarks: 0, blankMarks: 0.25, questions: [q("a1", "a"), q("a2", "a"), q("a3", "a")] }];
    const r = evaluate(s, [{ questionKey: "a1", selectedOptionId: "a" }, { questionKey: "a2", selectedOptionId: "skip" }], { startedAt: start, submittedAt: at(1) });
    expect(r).toMatchObject({ correct: 1, incorrect: 0, unanswered: 2, score: 0.75 });
    expect(r.questions.map((x) => x.marks)).toEqual([1, 0, -0.25]);
  });

  it("can go below zero and rounds the percentage to 2 places", () => {
    const wrong = ["q1", "q2", "q3", "q4", "q5", "q6"].map((k) => ({ questionKey: k, selectedOptionId: k === "q1" ? "b" : "a" }));
    const r = evaluate(sections, wrong, { startedAt: start, submittedAt: at(1) });
    // q1–q4 wrong (4 × −1), q5 right (+2), q6 wrong (−0.5)
    expect(r.score).toBe(-2.5);
    expect(r.percent).toBe(-12.5);
    const three = evaluate([{ key: "s", name: "S", marksPerQuestion: 1, negativeMarks: 0, questions: [q("a1", "a"), q("a2", "a"), q("a3", "a")] }], [{ questionKey: "a1", selectedOptionId: "a" }], { startedAt: start, submittedAt: at(1) });
    expect(three.percent).toBe(33.33);
  });

  it("decides pass or fail when a pass mark is set", () => {
    const answers = [{ questionKey: "q1", selectedOptionId: "a" }, { questionKey: "q2", selectedOptionId: "b" }, { questionKey: "q3", selectedOptionId: "c" }];
    expect(evaluate(sections, answers, { startedAt: start, submittedAt: at(1), passingPercent: 60 }).passed).toBe(true); // 12/20
    expect(evaluate(sections, answers, { startedAt: start, submittedAt: at(1), passingPercent: 61 }).passed).toBe(false);
  });

  it("caps time taken at the deadline and handles an empty test", () => {
    expect(evaluate(sections, [], { startedAt: start, submittedAt: at(4000), deadline: at(3600) }).timeTakenSec).toBe(3600);
    expect(evaluate([], [], { startedAt: start, submittedAt: at(5) })).toMatchObject({ total: 0, maxScore: 0, percent: 0, sectionScores: [] });
  });
});
