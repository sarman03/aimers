import { Clock, Video } from "lucide-react";
import { cn } from "@/lib/utils";
import { AnswerSheet } from "./answer-sheet";

const OPTIONS = ["Ribosome", "Mitochondria", "Golgi body", "Lysosome"];

const BARS = [
  { label: "Biology", value: 82 },
  { label: "Chemistry", value: 64 },
  { label: "Physics", value: 71 },
];

/**
 * The hero's right side: a window styled like the Aimers test screen (timer, one question, the answer sheet filling
 * in), with two small cards for the live class and the result. An example, labelled for screen readers; all motion is
 * CSS so it plays before JavaScript loads and settles instantly with reduced motion.
 */
export function ExamPreview({ className }: { className?: string }) {
  return (
    <div className={cn("relative", className)}>
      <p className="sr-only">Example of the Aimers test screen: a timed mock test with a question, an answer sheet and a subject-wise result.</p>
      <div aria-hidden className="relative">
        {/* Next live class */}
        <div className="absolute -top-[4.25rem] left-6 z-10 hidden items-center gap-3 rounded-2xl bg-night/90 py-2.5 pl-2.5 pr-4 ring-1 ring-inset ring-white/15 backdrop-blur sm:flex">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-400/15 text-emerald-300"><Video className="h-4.5 w-4.5" /></span>
          <span>
            <span className="block text-[13px] font-semibold text-white">Next live class</span>
            <span className="flex items-center gap-1.5 text-[12px] text-navy-100/75">
              <span className="relative flex h-1.5 w-1.5"><span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 motion-safe:animate-ping" /><span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-400" /></span>
              Google Meet, today 5:00 PM
            </span>
          </span>
        </div>

        {/* Test window */}
        <div className="overflow-hidden rounded-[24px] bg-white text-navy-900 shadow-[0_40px_90px_-30px_rgb(0_0_0/0.75)] ring-1 ring-white/10">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-mist px-5 py-3.5">
            <p className="truncate text-sm font-semibold">PAU CET mock test 3</p>
            <p className="flex shrink-0 items-center gap-1.5 rounded-full bg-navy-900 px-3 py-1 text-[13px] font-semibold tabular-nums text-white">
              <Clock className="h-3.5 w-3.5 text-gold-200" />
              <span>42:<span className="timer-sec" /></span>
              <span className="font-normal text-navy-100/70">left</span>
            </p>
          </div>
          <div className="grid gap-5 p-5 sm:grid-cols-[1.25fr_1fr] sm:gap-6">
            <div className="hidden sm:block">
              <p className="text-[12px] font-semibold text-slate-400">Question 14 of 50</p>
              <p className="mt-1.5 text-[15px] font-semibold leading-snug">Which organelle is known as the powerhouse of the cell?</p>
              <ul className="mt-4 space-y-2">
                {OPTIONS.map((o, i) => {
                  const picked = i === 1;
                  return (
                    <li key={o} className={cn("relative flex items-center gap-2.5 overflow-hidden rounded-xl border px-3 py-2 text-[13px] font-medium", picked ? "border-gold-400 bg-gold-50" : "border-slate-200 text-slate-600")}>
                                            <span className={cn("relative flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold", picked ? "border-transparent" : "border-slate-300 text-slate-400")}>
                        {picked && <span className="bubble-fill gold-fill absolute inset-0 rounded-full" style={{ ["--i" as string]: -1 }} />}
                        <span className="relative">{"ABCD"[i]}</span>
                      </span>
                      <span>{o}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
            <div className="sm:border-l sm:border-slate-100 sm:pl-6">
              <AnswerSheet bare compact title="Answer sheet" />
            </div>
          </div>
        </div>

        {/* Result */}
        <div className="absolute -bottom-12 right-6 z-10 hidden w-60 rounded-2xl bg-white p-4 text-navy-900 shadow-[0_30px_60px_-20px_rgb(2_8_23/0.6)] ring-1 ring-navy-900/5 lg:block xl:-right-10">
          <p className="text-[13px] font-semibold">Accuracy by subject</p>
          <ul className="mt-3 space-y-2">
            {BARS.map((b) => (
              <li key={b.label} className="grid grid-cols-[4.5rem_1fr_2.25rem] items-center gap-2 text-[12px]">
                <span className="text-slate-500">{b.label}</span>
                <span className="h-1.5 rounded-full bg-slate-100"><span className="block h-1.5 rounded-full bg-navy-700" style={{ width: `${b.value}%` }} /></span>
                <span className="text-right font-semibold tabular-nums">{b.value}%</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
