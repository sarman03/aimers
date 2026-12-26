import { SKIP_ID } from "./skip";

/**
 * Scores an attempt. Pure: same input, same result; no database, no clock.
 * Each question is correct (+marks), incorrect (−negative) or unanswered (−blank marks, usually 0). Choosing the skip
 * option is unanswered too, but never loses marks. An answer naming an option the question doesn't have counts as blank.
 */

export type EvalQuestion = {
  key: string;
  snapshot: { options: { id: string }[]; correctOptionId: string; subject: string | { toString(): string }; chapter?: string | { toString(): string } | null };
};
export type EvalSection = { key: string; name: string; marksPerQuestion: number; negativeMarks: number; blankMarks?: number; questions: EvalQuestion[] };
export type EvalAnswer = { questionKey: string; selectedOptionId: string | null };

export type Tally = { correct: number; incorrect: number; unanswered: number; total: number; score: number; maxScore: number };
export type QuestionOutcome = { key: string; selectedOptionId: string | null; status: "correct" | "incorrect" | "unanswered"; marks: number };
export type AttemptResult = Tally & {
  percent: number;
  passed: boolean | null;
  timeTakenSec: number;
  sectionScores: (Tally & { key: string; name: string })[];
  subjectBreakdown: (Tally & { subjectId: string })[];
  chapterBreakdown: (Tally & { chapterId: string; subjectId: string })[];
  questions: QuestionOutcome[];
};

const round2 = (n: number) => Math.round(n * 100) / 100;
const empty = (): Tally => ({ correct: 0, incorrect: 0, unanswered: 0, total: 0, score: 0, maxScore: 0 });

function add(t: Tally, o: QuestionOutcome, max: number) {
  t[o.status] += 1;
  t.total += 1;
  t.score = round2(t.score + o.marks);
  t.maxScore = round2(t.maxScore + max);
}

export function evaluate(
  sections: EvalSection[],
  answers: EvalAnswer[],
  opts: { startedAt: Date; submittedAt: Date; deadline?: Date; passingPercent?: number | null },
): AttemptResult {
  const chosen = new Map(answers.map((a) => [a.questionKey, a.selectedOptionId]));
  const total = empty();
  const sectionScores: AttemptResult["sectionScores"] = [];
  const subjects = new Map<string, Tally & { subjectId: string }>();
  const chapters = new Map<string, Tally & { chapterId: string; subjectId: string }>();
  const questions: QuestionOutcome[] = [];

  for (const s of sections) {
    const st = { ...empty(), key: s.key, name: s.name };
    for (const q of s.questions) {
      const sel = chosen.get(q.key) ?? null;
      const valid = sel !== null && q.snapshot.options.some((o) => o.id === sel);
      const status: QuestionOutcome["status"] = !valid ? "unanswered" : sel === q.snapshot.correctOptionId ? "correct" : "incorrect";
      const skipped = !valid && sel === SKIP_ID;
      const lost = status === "incorrect" ? s.negativeMarks : skipped ? 0 : (s.blankMarks ?? 0);
      const marks = status === "correct" ? s.marksPerQuestion : lost ? -lost : 0;
      const o: QuestionOutcome = { key: q.key, selectedOptionId: valid || skipped ? sel : null, status, marks };
      questions.push(o);
      add(st, o, s.marksPerQuestion);
      add(total, o, s.marksPerQuestion);
      const subjectId = q.snapshot.subject.toString();
      if (!subjects.has(subjectId)) subjects.set(subjectId, { ...empty(), subjectId });
      add(subjects.get(subjectId)!, o, s.marksPerQuestion);
      if (q.snapshot.chapter) {
        const chapterId = q.snapshot.chapter.toString();
        if (!chapters.has(chapterId)) chapters.set(chapterId, { ...empty(), chapterId, subjectId });
        add(chapters.get(chapterId)!, o, s.marksPerQuestion);
      }
    }
    sectionScores.push(st);
  }

  const percent = total.maxScore > 0 ? round2((total.score / total.maxScore) * 100) : 0;
  const end = opts.deadline && opts.submittedAt > opts.deadline ? opts.deadline : opts.submittedAt;
  return {
    ...total,
    percent,
    passed: opts.passingPercent == null ? null : percent >= opts.passingPercent,
    timeTakenSec: Math.max(0, Math.round((end.getTime() - opts.startedAt.getTime()) / 1000)),
    sectionScores,
    subjectBreakdown: [...subjects.values()],
    chapterBreakdown: [...chapters.values()],
    questions,
  };
}
