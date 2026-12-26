import { Check, Minus, X } from "lucide-react";
import type { Tally } from "@/lib/exams/evaluate";
import type { ResultView } from "@/lib/exams/views";
import { SKIP_ID } from "@/lib/exams/skip";
import { OPTION_LETTERS } from "@/lib/questions/labels";
import { cn } from "@/lib/utils";

const pct = (t: Tally) => (t.maxScore ? Math.round((t.score / t.maxScore) * 100) : 0);

export function TallyTable({ caption, rows }: { caption: string; rows: { label: string; sub?: string; t: Tally }[] }) {
  return (
    <div className="relative overflow-x-auto rounded-2xl border border-navy-100 bg-white">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-navy-50 text-[13px] text-slate-700">
          <tr>
            <th scope="col" className="px-4 py-3 font-semibold">{caption}</th>
            <th scope="col" className="px-3 py-3 font-semibold">Score</th>
            <th scope="col" className="px-3 py-3 font-semibold">Right</th>
            <th scope="col" className="px-3 py-3 font-semibold">Wrong</th>
            <th scope="col" className="px-3 py-3 font-semibold">Not answered</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-navy-100">
          {rows.map((r) => (
            <tr key={`${r.label}-${r.sub ?? ""}`}>
              <th scope="row" className="px-4 py-3 font-semibold text-navy-900">
                {r.label}
                {r.sub && <span className="block text-xs font-normal text-slate-600">{r.sub}</span>}
              </th>
              <td className="whitespace-nowrap px-3 py-3 tabular-nums">
                {r.t.score}/{r.t.maxScore}
                <span className="mt-1 block h-1.5 w-20 overflow-hidden rounded-full bg-navy-100" aria-hidden>
                  <span className="block h-full rounded-full bg-emerald-600" style={{ width: `${Math.max(0, pct(r.t))}%` }} />
                </span>
              </td>
              <td className="px-3 py-3 tabular-nums">{r.t.correct}</td>
              <td className="px-3 py-3 tabular-nums">{r.t.incorrect}</td>
              <td className="px-3 py-3 tabular-nums">{r.t.unanswered}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const STATUS = {
  correct: { label: "Right", icon: Check, cls: "bg-emerald-50 text-emerald-800" },
  incorrect: { label: "Wrong", icon: X, cls: "bg-red-50 text-red-800" },
  unanswered: { label: "Not answered", icon: Minus, cls: "bg-slate-100 text-slate-700" },
} as const;

export function QuestionReview({ q, showAnswers }: { q: ResultView["questions"][number]; showAnswers: boolean }) {
  const skipped = q.options.some((o) => o.chosen && o.id === SKIP_ID);
  const s = skipped ? { ...STATUS.unanswered, label: "Skipped" } : STATUS[q.status];
  return (
    <li className="rounded-2xl border border-navy-100 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold text-navy-900">Question {q.number}</h3>
        <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold", s.cls)}>
          <s.icon className="h-3.5 w-3.5" aria-hidden /> {s.label} · {q.marks > 0 ? `+${q.marks}` : q.marks}
        </span>
      </div>
      <p className="mt-2 whitespace-pre-line text-navy-900 [overflow-wrap:anywhere]">{q.text}</p>
      {/* eslint-disable-next-line @next/next/no-img-element -- question images come from /media or an imported https link */}
      {q.image && <img src={q.image} alt={`Figure for question ${q.number}`} className="mt-3 max-h-72 max-w-full rounded-lg border border-navy-100 object-contain" />}
      <ol className="mt-3 grid gap-2">
        {q.options.map((o, i) => {
          const tags = [o.chosen && "Your answer", o.correct && "Correct answer"].filter(Boolean).join(" · ");
          return (
            <li
              key={o.id}
              className={cn(
                "flex items-start gap-3 rounded-xl border p-3 text-sm",
                o.correct ? "border-emerald-600 bg-emerald-50" : o.chosen ? (showAnswers && !skipped ? "border-red-300 bg-red-50" : "border-navy-900 bg-navy-50") : "border-navy-100",
              )}
            >
              <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-xs font-bold text-navy-900 ring-1 ring-navy-200">{OPTION_LETTERS[i]}</span>
              <span className="min-w-0 pt-0.5">
                <span className="sr-only">Option {OPTION_LETTERS[i]}: </span>
                {o.text && <span className="block whitespace-pre-line text-navy-900 [overflow-wrap:anywhere]">{o.text}</span>}
                {/* eslint-disable-next-line @next/next/no-img-element -- see above */}
                {o.image && <img src={o.image} alt={`Option ${OPTION_LETTERS[i]} figure`} className="mt-1 max-h-40 max-w-full rounded-lg border border-navy-100 object-contain" />}
                {tags && <span className="mt-1 block text-xs font-bold text-navy-800">{tags}</span>}
              </span>
            </li>
          );
        })}
      </ol>
      {q.explanation && (
        <div className="mt-3 rounded-xl bg-navy-50 p-3 text-sm text-navy-900">
          <p className="font-semibold">Explanation</p>
          <p className="mt-1 whitespace-pre-line [overflow-wrap:anywhere]">{q.explanation}</p>
        </div>
      )}
    </li>
  );
}
