/** Small, pure helpers shared by the student and batch reports. */

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Score as a percentage of the maximum. Can be negative with negative marking. */
export function percentOf(score: number, max: number): number {
  return max > 0 ? round2((score / max) * 100) : 0;
}

/** Right ÷ answered, as a percentage; null when nothing was answered. */
export function accuracy(t: { correct: number; incorrect: number }): number | null {
  const answered = t.correct + t.incorrect;
  return answered ? round2((t.correct / answered) * 100) : null;
}

export function mean(values: number[]): number | null {
  return values.length ? round2(values.reduce((a, b) => a + b, 0) / values.length) : null;
}

export type Bucket = { label: string; from: number; to: number; count: number };

/** Ten 10-point buckets of score %. Negative scores count in the first, exactly 100 in the last. */
export function distribution(percents: number[]): Bucket[] {
  const buckets = Array.from({ length: 10 }, (_, i) => ({ label: `${i * 10}–${i * 10 + 10}`, from: i * 10, to: i * 10 + 10, count: 0 }));
  for (const p of percents) buckets[Math.min(9, Math.max(0, Math.floor(p / 10)))].count += 1;
  return buckets;
}

export type Counts = { correct: number; incorrect: number; unanswered: number };

/** Sums right/wrong/skipped counts by key (a subject or chapter id). */
export function mergeTallies(rows: (Counts & { key: string })[]): Map<string, Counts> {
  const out = new Map<string, Counts>();
  for (const r of rows) {
    const t = out.get(r.key) ?? { correct: 0, incorrect: 0, unanswered: 0 };
    t.correct += r.correct;
    t.incorrect += r.incorrect;
    t.unanswered += r.unanswered;
    out.set(r.key, t);
  }
  return out;
}
