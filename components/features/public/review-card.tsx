import { ArrowRight } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { SUPPORT_LABELS, type TestimonialItem } from "@/lib/content/types";
import { cn } from "@/lib/utils";
import { OriginalMessage } from "./original-message";

/** One student's message: the rank (if any), their own words in a chat bubble, English below, then who said it. */
export function ReviewCard({ t, lead = false }: { t: TestimonialItem; lead?: boolean }) {
  const muted = lead ? "text-navy-100/75" : "text-slate-600";
  return (
    <figure
      data-lead={lead || undefined}
      data-surface={lead ? "dark" : undefined}
      className={cn("group flex h-full flex-col rounded-[20px] p-6", lead ? "night text-white" : "bg-white text-navy-900 ring-1 ring-inset ring-navy-100")}
    >
      {t.support && (
        <p className={cn("mb-4 self-start rounded-full px-3 py-1 text-[13px] font-semibold", lead ? "bg-white/10 text-gold-200" : "bg-gold-50 text-gold-700")}>{SUPPORT_LABELS[t.support]}</p>
      )}
      {t.rank !== null && (
        <div className="mb-5 flex flex-wrap items-end gap-x-5 gap-y-2 font-display tabular-nums">
          {t.previousRank !== null && (
            <>
              <p className={cn("text-3xl font-semibold leading-none", muted)}>
                <span className="mb-1 block font-sans text-sm">{t.previousExam || "Earlier"} rank</span>
                {t.previousRank}
              </p>
              <ArrowRight aria-label="then" className={cn("mb-0.5 h-6 w-6", muted)} />
            </>
          )}
          <p className={cn("font-extrabold leading-[0.9]", lead ? "text-8xl text-gold-200" : "text-6xl")}>
            <span className={cn("mb-2 block font-sans text-sm font-semibold leading-tight", muted)}>{t.previousRank !== null ? `${t.exam} rank` : "Rank"}</span>
            {t.rank}
          </p>
          {t.achievement && <p className={cn("font-sans text-sm font-semibold", muted)}>{t.achievement}</p>}
        </div>
      )}
      {t.quote && (
        <blockquote className={cn("whitespace-pre-line rounded-2xl rounded-bl-md px-4 py-3.5 text-base font-medium leading-relaxed [overflow-wrap:anywhere]", lead ? "bg-white/[0.08]" : "bg-mist")}>
          {t.quote}
        </blockquote>
      )}
      {t.quoteEnglish && <p className={cn("mt-3 text-sm leading-relaxed", muted)}><b className="font-semibold">In English:</b> {t.quoteEnglish}</p>}
      <figcaption className="mt-auto flex items-center gap-3 pt-5">
        <Avatar name={t.studentName} photo={t.photo} size={40} className={lead && !t.photo ? "bg-gold-200 text-night" : undefined} />
        <span className="min-w-0">
          <span className="block font-semibold">{t.studentName}</span>
          <span className={cn("block text-sm", muted)}>{t.exam} {t.year}{t.rank === null && t.achievement ? ` · ${t.achievement}` : ""}</span>
        </span>
        {t.screenshot && <OriginalMessage src={t.screenshot} name={t.studentName} />}
      </figcaption>
    </figure>
  );
}

/** Ranks without a message (or beyond the ones shown as cards), as a wrapping row. */
export function RankRow({ items }: { items: TestimonialItem[] }) {
  if (items.length === 0) return null;
  return (
    <ul aria-label="More ranks" className="mt-5 flex flex-wrap gap-2.5">
      {items.map((t) => (
        <li key={t.id} className="rounded-full bg-white px-4 py-2 text-[15px] text-navy-900 ring-1 ring-inset ring-navy-100">
          <b className="font-display font-bold tabular-nums">Rank {t.rank}</b>{t.achievement && ` (${t.achievement})`} · {t.studentName}{t.support && ` · ${SUPPORT_LABELS[t.support]}`}
        </li>
      ))}
    </ul>
  );
}
