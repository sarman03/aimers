import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";
import type { StudentTestRow, StudentTestState } from "@/lib/exams/views";
import { formatDateTime } from "@/lib/format";

export const STATE_LABELS: Record<StudentTestState, string> = {
  open: "Open", in_progress: "In progress", upcoming: "Upcoming", done: "Completed", ended: "Window ended", closed: "Closed",
};

export function windowLine(t: Pick<StudentTestRow, "windowStart" | "windowEnd">): string | null {
  if (t.windowStart && t.windowEnd) return `${formatDateTime(t.windowStart)} – ${formatDateTime(t.windowEnd)}`;
  if (t.windowStart) return `Opens ${formatDateTime(t.windowStart)}`;
  if (t.windowEnd) return `Closes ${formatDateTime(t.windowEnd)}`;
  return null;
}

export function TestCard({ t, headingLevel = 3 }: { t: StudentTestRow; headingLevel?: 3 | 4 }) {
  const Title = `h${headingLevel}` as "h3" | "h4";
  const when = windowLine(t);
  return (
    <li className="flex flex-col rounded-2xl border border-navy-100 bg-white p-5">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={t.state === "open" || t.state === "in_progress" ? "green" : "navy"}>{STATE_LABELS[t.state]}</Badge>
        <span className="text-xs font-semibold text-slate-600">{t.typeLabel}</span>
        {t.isFree && <Badge tone="gold">Free</Badge>}
      </div>
      <Title className="mt-3 text-lg font-bold text-navy-900 [overflow-wrap:anywhere]">
        <Link href={`/student/tests/${t.id}`} className="underline-offset-4 hover:underline">{t.title}</Link>
      </Title>
      <p className="mt-1 text-sm text-slate-600">{t.questions} questions · {t.durationMin} min · {t.maxScore} marks</p>
      {when && <p className="mt-1 text-sm text-slate-600">{when}</p>}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-4">
        {t.latest ? (
          <Link href={`/student/attempts/${t.latest.attemptId}`} className="text-sm font-semibold text-navy-800 underline underline-offset-4">
            Last score {t.latest.score}/{t.latest.maxScore}
          </Link>
        ) : (
          <span className="text-xs text-slate-600">{t.maxAttempts > 1 ? `${t.attemptsUsed} of ${t.maxAttempts} attempts used` : t.attemptsUsed ? "Attempted" : "1 attempt"}</span>
        )}
        {t.state === "in_progress" && t.inProgressId ? (
          <Link href={`/exam/${t.inProgressId}`} className={buttonClasses()}>Resume<span className="sr-only"> {t.title}</span></Link>
        ) : t.state === "open" ? (
          <Link href={`/student/tests/${t.id}`} className={buttonClasses()}>{t.attemptsUsed ? "Try again" : "Start"}<span className="sr-only"> {t.title}</span></Link>
        ) : null}
      </div>
    </li>
  );
}
