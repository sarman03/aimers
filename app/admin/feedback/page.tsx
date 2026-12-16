import Link from "next/link";
import { FeedbackCard } from "@/components/admin/content/feedback-card";
import { PageHeader } from "@/components/admin/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { listFeedbackAdmin, type FeedbackStatus } from "@/lib/admin/content/feedback";
import { requireRole } from "@/lib/auth/session";
import { cn } from "@/lib/utils";

export const instant = false;

const TABS: { value: FeedbackStatus | "all"; label: string }[] = [
  { value: "new", label: "New" },
  { value: "reviewed", label: "Reviewed" },
  { value: "all", label: "All" },
];

export default async function FeedbackPage({ searchParams }: PageProps<"/admin/feedback">) {
  await requireRole(["admin"], "/admin/feedback");
  const sp = await searchParams;
  const status = sp.status === "reviewed" || sp.status === "all" ? sp.status : "new";
  const page = Number(sp.page ?? 1) || 1;
  const { rows, total, counts, pageSize } = await listFeedbackAdmin({ status, page });
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const href = (s: string, p = 1) => `/admin/feedback?status=${s}${p > 1 ? `&page=${p}` : ""}`;
  return (
    <>
      <PageHeader title="Feedback" description="Ratings and comments students send from their Support page." />
      <nav aria-label="Feedback status" className="mb-6 flex flex-wrap gap-2">
        {TABS.map((t) => {
          const n = t.value === "all" ? counts.new + counts.reviewed : counts[t.value];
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
        <EmptyState title="Nothing here" description={status === "new" ? "No new feedback. Students send feedback from their Support page." : "No feedback with this status."} />
      ) : (
        <div className="grid gap-4">{rows.map((f) => <FeedbackCard key={f.id} item={f} />)}</div>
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
