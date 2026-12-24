import Link from "next/link";
import { Download, FileText } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink, buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { requireRole } from "@/lib/auth/session";
import { requestNow } from "@/lib/classes/status";
import { formatDate } from "@/lib/format";
import { listMaterialsForStudent } from "@/lib/materials/access";
import { MATERIAL_TYPE_LABELS, formatFileSize } from "@/lib/materials/labels";

export const instant = false;

const NOTICES: Record<string, string> = {
  forbidden: "That material is for a batch you're not enrolled in, or your access has ended.",
  not_found: "That material is no longer available.",
};
const TYPES = Object.entries(MATERIAL_TYPE_LABELS).map(([value, label]) => ({ value, label }));
const fieldClass = "mt-1 h-11 w-full rounded-lg border border-navy-200 bg-white px-3 text-sm text-navy-900";

export default async function StudentMaterialsPage({ searchParams }: PageProps<"/student/materials">) {
  const user = await requireRole(["student"], "/student/materials");
  const sp = await searchParams;
  const s = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const filters = { course: s("course"), subject: s("subject"), type: s("type"), q: s("q") };
  const filtered = Object.values(filters).some(Boolean);
  const notice = s("notice") ? NOTICES[s("notice")!] : undefined;
  const { items, enrolled, options } = await listMaterialsForStudent(user.id, filters, new Date(requestNow()));

  const select = (name: string, label: string, all: string, opts: { value: string; label: string }[]) => (
    <div>
      <label htmlFor={`m-${name}`} className="text-[13px] font-semibold text-slate-600">{label}</label>
      <select id={`m-${name}`} name={name} defaultValue={s(name) ?? ""} className={fieldClass}>
        <option value="">{all}</option>
        {opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );

  return (
    <>
      <h1 className="text-3xl font-extrabold">Study material</h1>
      <p className="mt-2 text-slate-600">Notes, practice papers and previous years&rsquo; papers for your batches. PDFs and images open in your browser; other files download.</p>
      {notice && <p role="status" className="mt-6 rounded-xl border border-gold-300 bg-gold-50 p-4 text-sm font-semibold text-navy-900">{notice}</p>}

      <form method="get" action="/student/materials" role="search" aria-label="Filter study material" className="mt-6 grid gap-3 rounded-2xl border border-navy-100 bg-white p-4 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr_auto] lg:items-end">
        <div>
          <label htmlFor="m-q" className="text-[13px] font-semibold text-slate-600">Search</label>
          <input id="m-q" name="q" type="search" defaultValue={filters.q} placeholder="Title" className={fieldClass} />
        </div>
        {select("course", "Course", "All courses", options.courses)}
        {select("subject", "Subject", "All subjects", options.subjects)}
        {select("type", "Type", "All types", TYPES)}
        <div className="flex gap-2">
          <button type="submit" className={buttonClasses({ variant: "secondary", className: "flex-1" })}>Apply</button>
          {filtered && <Link href="/student/materials" className={buttonClasses({ variant: "ghost" })}>Clear</Link>}
        </div>
      </form>

      <div className="mt-6">
        {items.length === 0 ? (
          filtered ? (
            <EmptyState title="Nothing matches these filters" description="Try another subject or type, or clear the filters." />
          ) : enrolled ? (
            <EmptyState title="No study material yet" description="Your teachers will add notes and papers here. Check back soon." />
          ) : (
            <EmptyState title="No study material yet" description="Enrol in a course to get its notes and papers." action={<ButtonLink href="/courses">Browse courses</ButtonLink>} />
          )
        ) : (
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {items.map((m) => (
              <li key={m.id} className="flex flex-col rounded-2xl border border-navy-100 bg-white p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge>{m.typeLabel}</Badge>
                  {m.isFree && <Badge tone="gold">Free</Badge>}
                </div>
                <h2 className="mt-3 flex items-start gap-2 text-lg font-bold text-navy-900">
                  <FileText className="mt-1 h-5 w-5 shrink-0 text-navy-700" aria-hidden />
                  <span className="[overflow-wrap:anywhere]">{m.title}</span>
                </h2>
                <p className="mt-1 text-sm text-slate-600">{[m.subject, m.chapter].filter(Boolean).join(" › ")}</p>
                {m.description && <p className="mt-2 text-sm text-slate-700">{m.description}</p>}
                <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-4">
                  <span className="text-xs text-slate-600">{m.format} · {formatFileSize(m.fileSize)} · {formatDate(m.createdAt)}</span>
                  <a href={`/api/materials/${m.id}/download`} target="_blank" rel="noopener" className={buttonClasses()}>
                    <Download className="h-4 w-4" aria-hidden /> Download<span className="sr-only"> {m.title}</span>
                  </a>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
