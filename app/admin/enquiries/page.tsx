import Link from "next/link";
import { EnquiryCard } from "@/components/admin/content/enquiry-card";
import { PageHeader } from "@/components/admin/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { ENQUIRY_STATUSES, listEnquiriesAdmin, type EnquiryStatus } from "@/lib/admin/content/enquiries";
import { requireRole } from "@/lib/auth/session";
import { cn } from "@/lib/utils";

export const instant = false;

const TABS: { value: EnquiryStatus | "all"; label: string }[] = [
  { value: "new", label: "New" },
  { value: "contacted", label: "Contacted" },
  { value: "closed", label: "Closed" },
  { value: "all", label: "All" },
];

export default async function EnquiriesPage({ searchParams }: PageProps<"/admin/enquiries">) {
  await requireRole(["admin"], "/admin/enquiries");
  const sp = await searchParams;
  const status = (ENQUIRY_STATUSES as readonly string[]).includes(String(sp.status)) || sp.status === "all" ? (sp.status as EnquiryStatus | "all") : "new";
  const page = Number(sp.page ?? 1) || 1;
  const { rows, total, counts, pageSize } = await listEnquiriesAdmin({ status, page });
  const all = counts.new + counts.contacted + counts.closed;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const href = (s: string, p = 1) => `/admin/enquiries?status=${s}${p > 1 ? `&page=${p}` : ""}`;
  return (
    <>
      <PageHeader title="Enquiries" description="Messages sent from the Contact page. Call or WhatsApp the student, then update the status." />
      <nav aria-label="Enquiry status" className="mb-6 flex flex-wrap gap-2">
        {TABS.map((t) => {
          const n = t.value === "all" ? all : counts[t.value];
          const active = t.value === status;
          return (
            <Link
              key={t.value}
              href={href(t.value)}
              aria-current={active ? "page" : undefined}
              className={cn("inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold", active ? "border-navy-900 bg-navy-900 text-white" : "border-navy-200 bg-white text-navy-900 hover:bg-navy-50")}
            >
              {t.label} <span className={cn("rounded-full px-2 text-xs", active ? "bg-white/15" : "bg-navy-50")}>{n}</span>
            </Link>
          );
        })}
      </nav>
      {rows.length === 0 ? (
        <EmptyState title="Nothing here" description={status === "new" ? "No new enquiries. New messages from the Contact page appear here." : "No enquiries with this status."} />
      ) : (
        <div className="grid gap-4">{rows.map((e) => <EnquiryCard key={e.id} enquiry={e} />)}</div>
      )}
      {pages > 1 && (
        <nav aria-label="Pages" className="mt-6 flex items-center justify-between gap-4 text-sm">
          {page > 1 ? <Link href={href(status, page - 1)} className="inline-flex min-h-11 items-center font-semibold text-gold-700">← Newer</Link> : <span />}
          <span className="text-slate-600">Page {page} of {pages}</span>
          {page < pages ? <Link href={href(status, page + 1)} className="inline-flex min-h-11 items-center font-semibold text-gold-700">Older →</Link> : <span />}
        </nav>
      )}
    </>
  );
}
