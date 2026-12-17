import { cn } from "@/lib/utils";

const OPTIONS = ["A", "B", "C", "D"] as const;
// The marked answer for each row, and whether it was right: four right, one wrong.
const ROWS = [
  { pick: 1, right: true },
  { pick: 3, right: true },
  { pick: 0, right: false },
  { pick: 2, right: true },
  { pick: 1, right: true },
];

/**
 * The hero's signature: an OMR-style answer sheet whose bubbles fill in gold one by one while the score counts up.
 * Pure CSS (globals.css: .bubble-fill, .score-count), so it plays before JavaScript loads and settles instantly with
 * reduced motion. Decorative: screen readers get one sentence instead.
 */
export function AnswerSheet({ className, compact = false, bare = false, title = "Biology test" }: { className?: string; compact?: boolean; bare?: boolean; title?: string }) {
  const right = ROWS.filter((r) => r.right).length;
  return (
    <div className={cn(!bare && "rounded-[20px] bg-white p-4 text-navy-900 shadow-[0_30px_60px_-20px_rgb(2_8_23/0.6)] ring-1 ring-navy-900/5 sm:p-5", className)}>
      <p className="sr-only">Sample answer sheet from an Aimers practice test: {right} of {ROWS.length} correct.</p>
      <div aria-hidden>
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 truncate text-[13px] font-semibold text-slate-500">{title}</p>
          <p className="shrink-0 whitespace-nowrap rounded-full bg-emerald-50 px-2.5 py-0.5 text-[13px] font-semibold text-emerald-700">
            <span className="score-count tabular-nums" style={{ ["--score-to" as string]: right }} /> / {ROWS.length} correct
          </p>
        </div>
        <ol className={cn("mt-3 space-y-2", compact && "space-y-1.5")}>
          {ROWS.map((row, i) => (
            <li key={i} className="flex items-center gap-3">
              <span className="w-5 text-right text-xs font-semibold tabular-nums text-slate-400">{i + 1}</span>
              <span className="flex gap-1.5 sm:gap-2">
                {OPTIONS.map((o, j) => {
                  const picked = j === row.pick;
                  return (
                    <span key={o} className={cn("relative flex items-center justify-center rounded-full border text-[11px] font-semibold", compact ? "h-6 w-6" : "h-7 w-7", picked ? "border-transparent" : "border-slate-300 text-slate-400")}>
                      {picked && (
                        <span
                          className={cn("bubble-fill absolute inset-0 rounded-full", row.right ? "gold-fill" : "bg-rose-400")}
                          style={{ ["--i" as string]: i }}
                        />
                      )}
                      <span className={cn("relative", picked && (row.right ? "text-night" : "text-white"))}>{o}</span>
                    </span>
                  );
                })}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
