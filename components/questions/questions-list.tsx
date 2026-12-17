import Link from "next/link";
import { ImageIcon } from "lucide-react";
import { Table, Td, Th } from "@/components/admin/table";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonClasses } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import { questionQuery } from "@/lib/questions/filters";
import { DIFFICULTY_LABELS } from "@/lib/questions/labels";
import type { QuestionFilters, QuestionFormOptions, QuestionRow } from "@/lib/questions/questions";
import { cn } from "@/lib/utils";

const DIFFICULTIES = Object.entries(DIFFICULTY_LABELS).map(([value, label]) => ({ value, label }));
const fieldClass = "mt-1 h-11 w-full rounded-lg border border-navy-200 bg-white px-3 text-sm text-navy-900";
type Option = { value: string; label: string };

/** A plain GET form: filters live in the URL, so a filtered list can be bookmarked or exported. */
export function QuestionFiltersForm({ base, filters, options, hidden = {}, archivedFilter = true }: {
  base: string;
  filters: QuestionFilters;
  options: QuestionFormOptions;
  /** Extra values kept in the URL, such as the test section a picker adds to. */
  hidden?: Record<string, string>;
  archivedFilter?: boolean;
}) {
  const select = (name: keyof QuestionFilters, label: string, all: string, opts: Option[]) => (
    <div>
      <label htmlFor={`qf-${name}`} className="text-xs font-semibold uppercase tracking-wider text-slate-600">{label}</label>
      <select id={`qf-${name}`} name={name} defaultValue={(filters[name] as string | undefined) ?? ""} className={fieldClass}>
        <option value="">{all}</option>
        {opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
  // Chapters and topics are listed in full (with their subject or chapter) so the form works without JavaScript.
  const subjectName = new Map(options.subjects.map((s) => [s.value, s.label]));
  const chapterName = new Map(options.chapters.map((c) => [c.value, c.label]));
  const clearHref = `${base}${Object.keys(hidden).length ? `?${new URLSearchParams(hidden)}` : ""}`;
  return (
    <form method="get" action={base} role="search" aria-label="Filter questions" className="mb-6 grid gap-3 rounded-2xl border border-navy-100 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <div className="sm:col-span-2">
        <label htmlFor="qf-q" className="text-xs font-semibold uppercase tracking-wider text-slate-600">Search</label>
        <input id="qf-q" name="q" type="search" defaultValue={filters.q} placeholder="Words in the question, options or explanation" className={fieldClass} />
      </div>
      {select("subject", "Subject", "All subjects", options.subjects)}
      {select("difficulty", "Difficulty", "Any difficulty", DIFFICULTIES)}
      {select("chapter", "Chapter", "All chapters", options.chapters.map((c) => ({ value: c.value, label: `${subjectName.get(c.parent) ?? ""} › ${c.label}` })))}
      {select("topic", "Topic", "All topics", options.topics.map((t) => ({ value: t.value, label: `${chapterName.get(t.parent) ?? ""} › ${t.label}` })))}
      {select("exam", "Exam", "Any exam", options.exams)}
      {options.authors.length > 0 ? select("author", "Author", "Anyone", options.authors) : <span className="hidden lg:block" />}
      <div>
        <label htmlFor="qf-from" className="text-xs font-semibold uppercase tracking-wider text-slate-600">Added on or after</label>
        <input id="qf-from" name="from" type="date" defaultValue={filters.from} className={fieldClass} />
      </div>
      {archivedFilter ? (
        <label className="flex min-h-11 items-center gap-2 self-end text-sm font-medium text-navy-900">
          <input type="checkbox" name="archived" value="1" defaultChecked={filters.archived} className="h-5 w-5 accent-navy-900" /> Show archived only
        </label>
      ) : <span className="hidden lg:block" />}
      <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-2 lg:justify-end">
        <Link href={clearHref} className={buttonClasses({ variant: "ghost" })}>Clear</Link>
        <button type="submit" className={buttonClasses({ variant: "secondary" })}>Apply filters</button>
      </div>
    </form>
  );
}

const TONE: Record<string, string> = { easy: "bg-emerald-50 text-emerald-800", medium: "bg-gold-50 text-gold-700", hard: "bg-red-50 text-red-800" };

export function QuestionsTable({ rows, base, total, filtered }: { rows: QuestionRow[]; base: string; total: number; filtered: boolean }) {
  if (rows.length === 0) {
    return filtered
      ? <EmptyState title="No questions match" description="Try fewer filters, or clear them." />
      : <EmptyState title="No questions yet" description="Add questions one by one, or import a CSV or Excel file." />;
  }
  return (
    <>
      <p className="mb-2 text-sm text-slate-600">{total === 1 ? "1 question" : `${total.toLocaleString("en-IN")} questions`}</p>
      <Table caption="Questions" head={<><Th>Question</Th><Th>Difficulty</Th><Th>Version</Th><Th>Author</Th><Th>Added</Th></>}>
        {rows.map((q) => (
          <tr key={q.id}>
            <Td className="max-w-xl">
              <Link href={`${base}/${q.id}`} className="font-semibold text-navy-900 underline-offset-4 hover:underline [overflow-wrap:anywhere]">{q.excerpt}</Link>
              <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-600">
                {[q.exam, q.subject, q.chapter, q.topic].filter(Boolean).join(" › ")}
                {q.hasImages && <span className="inline-flex items-center gap-1"><ImageIcon className="h-3.5 w-3.5" aria-hidden /> Has images</span>}
                {q.isArchived && <span className="rounded-full bg-slate-100 px-2 font-semibold text-slate-700">Archived</span>}
              </span>
            </Td>
            <Td><span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold", TONE[q.difficulty])}>{q.difficultyLabel}</span></Td>
            <Td className="tabular-nums">v{q.version}</Td>
            <Td className="whitespace-nowrap">{q.author}</Td>
            <Td className="whitespace-nowrap">{formatDate(q.createdAt)}</Td>
          </tr>
        ))}
      </Table>
    </>
  );
}

/** "New question", "Import" and the two export links, which carry the current filters. */
export function QuestionActions({ base, filters }: { base: string; filters: QuestionFilters }) {
  const exportHref = (format: string) => `${base}/export${questionQuery({ ...filters, page: undefined }, { format })}`;
  return (
    <div className="flex flex-wrap gap-2">
      <Link href={`${base}/new`} className={buttonClasses()}>New question</Link>
      <Link href={`${base}/import`} className={buttonClasses({ variant: "outline" })}>Import</Link>
      <a href={exportHref("csv")} className={buttonClasses({ variant: "ghost" })} download>Export CSV</a>
      <a href={exportHref("xlsx")} className={buttonClasses({ variant: "ghost" })} download>Export Excel</a>
    </div>
  );
}
