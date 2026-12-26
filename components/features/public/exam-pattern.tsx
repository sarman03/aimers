import { PATTERNS, patternSummary, type PatternKey, type TestPattern } from "@/lib/exams/patterns";

const lost = (n: number) => (n === 0 ? "0" : `−${n.toFixed(2)}`);
const cell = "py-2.5 pl-3 text-right tabular-nums";

/** The full test of an exam, section by section: the same patterns staff start a test from. */
export function ExamPattern({ patterns }: { patterns: PatternKey[] }) {
  return (
    <div className="mt-6 grid gap-4 xl:grid-cols-[repeat(auto-fit,minmax(20rem,1fr))]">
      {patterns.map((key) => {
        const { label, sections, skipOption }: TestPattern = PATTERNS[key];
        const blankLoses = sections.some((s) => s.blankMarks > 0);
        return (
          <div key={key} className="rounded-[20px] border border-navy-100 bg-white p-5 sm:p-6">
            <h3 className="font-display text-lg font-bold text-navy-900">{label}</h3>
            <p className="mt-1 text-sm font-semibold text-gold-700">{patternSummary(key)}</p>
            <table className="mt-4 w-full text-sm text-navy-900">
              <thead>
                <tr className="border-b border-navy-100 text-xs text-slate-600">
                  <th scope="col" className="pb-2 text-left font-semibold">Section</th>
                  <th scope="col" className="pb-2 pl-3 text-right font-semibold">Questions</th>
                  <th scope="col" className="pb-2 pl-3 text-right font-semibold">Marks</th>
                  <th scope="col" className="pb-2 pl-3 text-right font-semibold">Wrong answer</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-100">
                {sections.map((s) => (
                  <tr key={s.name}>
                    <th scope="row" className="py-2.5 text-left font-semibold">{s.name}</th>
                    <td className={cell}>{s.questions}</td>
                    <td className={cell}>{s.questions * s.marksPerQuestion}</td>
                    <td className={cell}>{lost(s.negativeMarks)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {skipOption && (
              <p className="mt-4 rounded-xl bg-mist px-4 py-3 text-sm text-slate-700">
                Every question has an option E, &ldquo;I don&rsquo;t know / skip&rdquo;. Choose it when you don&rsquo;t know the answer{blankLoses ? ": a question left blank loses marks" : ", instead of leaving the question blank"}.
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
