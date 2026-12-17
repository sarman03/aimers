import { Check } from "lucide-react";
import { OPTION_LETTERS } from "@/lib/questions/labels";
import { cn } from "@/lib/utils";

type Props = { text: string; image: string | null; options: { text: string; image: string | null; correct: boolean }[]; explanation?: string };

/** How the question reads, with the correct option marked. Text keeps its line breaks and is never parsed as HTML. */
export function QuestionPreview({ text, image, options, explanation }: Props) {
  return (
    <div className="rounded-2xl border border-navy-100 bg-white p-5">
      <p className="whitespace-pre-line text-navy-900 [overflow-wrap:anywhere]">{text}</p>
      {/* eslint-disable-next-line @next/next/no-img-element -- question images come from /media or an imported https link */}
      {image && <img src={image} alt="Question figure" className="mt-3 max-h-72 max-w-full rounded-lg border border-navy-100 object-contain" />}
      <ol className="mt-4 grid gap-2">
        {options.map((o, i) => (
          <li key={i} className={cn("flex items-start gap-3 rounded-xl border p-3", o.correct ? "border-emerald-600 bg-emerald-50" : "border-navy-100")}>
            <span aria-hidden className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold", o.correct ? "bg-emerald-700 text-white" : "bg-navy-50 text-navy-900")}>
              {o.correct ? <Check className="h-4 w-4" /> : OPTION_LETTERS[i]}
            </span>
            <div className="min-w-0 pt-0.5">
              <span className="sr-only">Option {OPTION_LETTERS[i]}{o.correct ? " (correct)" : ""}: </span>
              {o.text && <p className="whitespace-pre-line text-navy-900 [overflow-wrap:anywhere]">{o.text}</p>}
              {/* eslint-disable-next-line @next/next/no-img-element -- see above */}
              {o.image && <img src={o.image} alt={`Option ${OPTION_LETTERS[i]} figure`} className="mt-1 max-h-40 max-w-full rounded-lg border border-navy-100 object-contain" />}
            </div>
          </li>
        ))}
      </ol>
      {explanation && (
        <div className="mt-4 rounded-xl bg-navy-50 p-3 text-sm text-navy-900">
          <p className="font-semibold">Explanation</p>
          <p className="mt-1 whitespace-pre-line [overflow-wrap:anywhere]">{explanation}</p>
        </div>
      )}
    </div>
  );
}
