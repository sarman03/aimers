import Link from "next/link";
import { Download } from "lucide-react";
import { StatusPill, Table, Td, Th } from "@/components/admin/table";
import { EmptyState } from "@/components/ui/empty-state";
import { buttonClasses } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import { MATERIAL_TYPE_LABELS, formatFileSize } from "@/lib/materials/labels";
import { formatLabel, viewKind } from "@/lib/storage/formats";
import type { MaterialFilters, StaffMaterialRow } from "@/lib/materials/materials";

const TYPES = Object.entries(MATERIAL_TYPE_LABELS).map(([value, label]) => ({ value, label }));
const selectClass = "h-11 w-full rounded-lg border border-navy-200 bg-white px-3 text-sm text-navy-900";

type Option = { value: string; label: string };

/** A plain GET form, so filters live in the URL and work without JavaScript. */
export function MaterialFiltersForm({ base, filters, subjects, batches }: { base: string; filters: MaterialFilters; subjects: Option[]; batches: Option[] }) {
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
    <form method="get" action={base} role="search" aria-label="Filter materials" className="mb-6 grid gap-3 rounded-2xl border border-navy-100 bg-white p-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1.5fr_auto] lg:items-end">
      <div>
        <label htmlFor="f-q" className="text-[13px] font-semibold text-slate-600">Search</label>
        <input id="f-q" name="q" type="search" defaultValue={filters.q} placeholder="Title" className={`mt-1 ${selectClass}`} />
      </div>
      {select("type", "Type", "All types", TYPES, filters.type)}
      {select("subject", "Subject", "All subjects", subjects, filters.subject)}
      {select("batch", "Batch", "All batches", batches, filters.batch)}
      <button type="submit" className={buttonClasses({ variant: "secondary" })}>Apply</button>
    </form>
  );
}

export function StaffMaterialsTable({ rows, base, emptyText }: { rows: StaffMaterialRow[]; base: string; emptyText: string }) {
  if (rows.length === 0) return <EmptyState title="No materials found" description={emptyText} />;
  return (
    <Table caption="Study materials" head={<><Th>Material</Th><Th>Type</Th><Th>For</Th><Th>Status</Th><Th className="text-right">Times opened</Th><Th><span className="sr-only">File</span></Th></>}>
      {rows.map((m) => (
        <tr key={m.id}>
          <Td>
            {m.canEdit ? (
              <Link href={`${base}/${m.id}`} className="font-semibold text-navy-900 underline-offset-4 hover:underline">{m.title}</Link>
            ) : (
              <span className="font-semibold">{m.title}</span>
            )}
            <span className="block text-xs text-slate-600">{[m.subject, m.chapter, m.topic].filter(Boolean).join(" › ")} · {formatLabel(m.fileName)} · {formatFileSize(m.fileSize)} · {formatDate(m.createdAt)}</span>
          </Td>
          <Td className="whitespace-nowrap">{m.typeLabel}</Td>
          <Td>{m.batches.length ? m.batches.map((b) => b.label).join(", ") : <span className="text-slate-600">All students</span>}</Td>
          <Td>
            <span className="flex flex-wrap gap-1">
              <StatusPill on={m.isPublished && viewKind(m.fileName) !== null} onLabel="Visible" offLabel={m.isPublished ? "Hidden: replace with a PDF" : "Draft"} />
              {m.isFree && <span className="inline-flex rounded-full bg-gold-50 px-2.5 py-0.5 text-xs font-bold text-gold-700">Free</span>}
            </span>
          </Td>
          <Td className="text-right tabular-nums">{m.downloads}</Td>
          <Td>
            <a href={`/api/materials/${m.id}/download`} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-navy-800 underline-offset-4 hover:underline">
              <Download className="h-4 w-4" aria-hidden /> Open<span className="sr-only"> {m.title}</span>
            </a>
          </Td>
        </tr>
      ))}
    </Table>
  );
}

export function Pager({ page, pages, href }: { page: number; pages: number; href: (p: number) => string }) {
  if (pages <= 1) return null;
  return (
    <nav aria-label="Pages" className="mt-6 flex items-center justify-between gap-4 text-sm">
      {page > 1 ? <Link href={href(page - 1)} className="inline-flex min-h-11 items-center font-semibold text-gold-700">← Previous</Link> : <span />}
      <span className="text-slate-600">Page {page} of {pages}</span>
      {page < pages ? <Link href={href(page + 1)} className="inline-flex min-h-11 items-center font-semibold text-gold-700">Next →</Link> : <span />}
    </nav>
  );
}

export function readMaterialFilters(sp: Record<string, string | string[] | undefined>): MaterialFilters {
  const s = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  return { q: s("q"), type: s("type"), subject: s("subject"), batch: s("batch"), page: Number(s("page") ?? 1) || 1 };
}

export function filtersHref(base: string, f: MaterialFilters, page: number): string {
  const q = new URLSearchParams();
  for (const k of ["q", "type", "subject", "batch"] as const) if (f[k]) q.set(k, f[k]!);
  if (page > 1) q.set("page", String(page));
  const s = q.toString();
  return s ? `${base}?${s}` : base;
}
