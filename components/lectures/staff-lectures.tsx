import Link from "next/link";
import { StatusPill, Table, Td, Th } from "@/components/admin/table";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDate } from "@/lib/format";
import { formatDuration } from "@/lib/lectures/labels";
import type { LectureFilters, StaffLectureRow } from "@/lib/lectures/lectures";
import { formatFileSize } from "@/lib/materials/labels";

const selectClass = "h-11 w-full rounded-lg border border-navy-200 bg-white px-3 text-sm text-navy-900";
type Option = { value: string; label: string };

/** A plain GET form, so filters live in the URL and work without JavaScript. */
export function LectureFiltersForm({ base, filters, subjects, batches }: { base: string; filters: LectureFilters; subjects: Option[]; batches: Option[] }) {
  const select = (name: string, label: string, all: string, options: Option[], value?: string) => (
    <div>
      <label htmlFor={`f-${name}`} className="text-[13px] font-semibold text-slate-600">{label}</label>
      <select id={`f-${name}`} name={name} defaultValue={value ?? ""} className={`mt-1 ${selectClass}`}>
        <option value="">{all}</option>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
  return (
    <form method="get" action={base} role="search" aria-label="Filter lectures" className="mb-6 grid gap-3 rounded-2xl border border-navy-100 bg-white p-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1.5fr_auto] lg:items-end">
      <div>
        <label htmlFor="f-q" className="text-[13px] font-semibold text-slate-600">Search</label>
        <input id="f-q" name="q" type="search" defaultValue={filters.q} placeholder="Title" className={`mt-1 ${selectClass}`} />
      </div>
      {select("subject", "Subject", "All subjects", subjects, filters.subject)}
      {select("batch", "Batch", "All batches", batches, filters.batch)}
      <button type="submit" className={buttonClasses({ variant: "secondary" })}>Apply</button>
    </form>
  );
}

export function StaffLecturesTable({ rows, base, emptyText }: { rows: StaffLectureRow[]; base: string; emptyText: string }) {
  if (rows.length === 0) return <EmptyState title="No lectures found" description={emptyText} />;
  return (
    <Table caption="Recorded lectures" head={<><Th>Lecture</Th><Th>For</Th><Th>Status</Th><Th className="text-right">Watched by</Th></>}>
      {rows.map((l) => (
        <tr key={l.id}>
          <Td>
            {l.canEdit ? (
              <Link href={`${base}/${l.id}`} className="font-semibold text-navy-900 underline-offset-4 hover:underline">{l.title}</Link>
            ) : (
              <span className="font-semibold">{l.title}</span>
            )}
            <span className="block text-xs text-slate-600">
              {[[l.subject, l.chapter, l.topic].filter(Boolean).join(" › "), formatDuration(l.durationSec), formatFileSize(l.videoSize), formatDate(l.createdAt)].filter(Boolean).join(" · ")}
            </span>
            {l.liveClass && <span className="block text-xs text-slate-600">Recording of {l.liveClass}</span>}
          </Td>
          <Td>{l.batches.length ? l.batches.map((b) => b.label).join(", ") : <span className="text-slate-600">All students</span>}</Td>
          <Td>
            <span className="flex flex-wrap gap-1">
              <StatusPill on={l.isPublished} onLabel="Visible" offLabel="Draft" />
              {l.isFree && <span className="inline-flex rounded-full bg-gold-50 px-2.5 py-0.5 text-xs font-bold text-gold-700">Free</span>}
            </span>
          </Td>
          <Td className="text-right tabular-nums">{l.viewers === 1 ? "1 student" : `${l.viewers} students`}</Td>
        </tr>
      ))}
    </Table>
  );
}

export function readLectureFilters(sp: Record<string, string | string[] | undefined>): LectureFilters {
  const s = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  return { q: s("q"), subject: s("subject"), batch: s("batch"), page: Number(s("page") ?? 1) || 1 };
}

export function lectureFiltersHref(base: string, f: LectureFilters, page: number): string {
  const q = new URLSearchParams();
  for (const k of ["q", "subject", "batch"] as const) if (f[k]) q.set(k, f[k]!);
  if (page > 1) q.set("page", String(page));
  const s = q.toString();
  return s ? `${base}?${s}` : base;
}
