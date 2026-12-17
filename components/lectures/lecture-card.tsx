import Link from "next/link";
import { CheckCircle2, Play } from "lucide-react";
import { formatDate } from "@/lib/format";
import type { StudentLectureView } from "@/lib/lectures/access";
import { formatDuration } from "@/lib/lectures/labels";
import { cn } from "@/lib/utils";

/** The progress line under a lecture: watched, part watched, or not started. */
export function progressText(l: StudentLectureView): string {
  if (!l.progress) return "Not started";
  if (l.progress.completed) return "Watched";
  return `${l.progress.percent}% watched`;
}

/** A lecture in a grid: a dark "screen" with the length and a progress bar, then the title and subject. */
export function LectureCard({ l, headingLevel = 2 }: { l: StudentLectureView; headingLevel?: 2 | 3 }) {
  const H = headingLevel === 2 ? "h2" : "h3";
  const meta = [l.subject, l.chapter].filter(Boolean).join(" › ");
  const done = l.progress?.completed;
  return (
    <li className="group relative flex flex-col overflow-hidden rounded-[20px] border border-navy-100 bg-white transition-shadow hover:shadow-[0_12px_32px_-16px_rgb(5_15_36/0.35)] has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-navy-700">
      <div className="night relative grid aspect-video place-items-center overflow-hidden">
        <span className="grid h-12 w-12 place-items-center rounded-full bg-white/10 ring-1 ring-inset ring-white/25 transition-transform group-hover:scale-105">
          <Play className="ml-0.5 h-5 w-5 fill-white text-white" aria-hidden />
        </span>
        <span className="absolute left-4 top-3 max-w-[70%] truncate text-xs font-semibold text-gold-200">{l.subject}</span>
        {l.durationSec && <span className="absolute bottom-3 right-3 rounded-md bg-night/80 px-1.5 py-0.5 text-xs font-semibold tabular-nums text-white">{formatDuration(l.durationSec)}</span>}
        {l.progress && (
          <span className="absolute inset-x-0 bottom-0 h-1 bg-white/15" aria-hidden>
            <span className={cn("block h-full", done ? "bg-emerald-400" : "gold-fill")} style={{ width: `${l.progress.percent}%` }} />
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <H className="font-display text-base font-semibold leading-snug text-navy-900 [overflow-wrap:anywhere]">
          <Link href={`/student/lectures/${l.id}`} className="after:absolute after:inset-0 focus-visible:outline-none">{l.title}</Link>
        </H>
        {meta && <p className="mt-1 text-sm text-slate-600">{meta}</p>}
        <p className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-3 text-xs text-slate-600">
          <span className={cn("inline-flex items-center gap-1 font-semibold", done ? "text-emerald-700" : l.progress ? "text-gold-700" : "text-slate-600")}>
            {done && <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />}
            {progressText(l)}
          </span>
          <span>{l.classDate ? `Class of ${formatDate(l.classDate)}` : `Added ${formatDate(l.createdAt)}`}</span>
          {l.isFree && <span className="rounded-full bg-gold-50 px-2 py-0.5 font-semibold text-gold-700">Free</span>}
        </p>
      </div>
    </li>
  );
}
