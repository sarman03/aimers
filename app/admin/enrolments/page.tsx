import Link from "next/link";
import { Mail, Phone } from "lucide-react";
import { PageHeader } from "@/components/admin/page-header";
import { ActionButton } from "@/components/admin/students/action-button";
import { WhatsAppIcon } from "@/components/brand/whatsapp-icon";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { requireRole } from "@/lib/auth/session";
import { listRequestsAdmin, type RequestStatus } from "@/lib/enrolments/requests";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { buildWhatsAppLink, normalizeIndianNumber } from "@/lib/whatsapp";
import { setRequestStatusAction } from "./actions";

export const instant = false;

const TABS: { value: RequestStatus; label: string }[] = [
  { value: "new", label: "New" },
  { value: "activated", label: "Activated" },
  { value: "dismissed", label: "Dismissed" },
];
const linkClass = "inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-navy-900 hover:bg-navy-50 [overflow-wrap:anywhere]";

export default async function EnrolmentRequestsPage({ searchParams }: PageProps<"/admin/enrolments">) {
  await requireRole(["admin"], "/admin/enrolments");
  const sp = await searchParams;
  const status = TABS.find((t) => t.value === sp.status)?.value ?? "new";
  const page = Math.max(1, Number(sp.page ?? 1) || 1);
  const { rows, counts, total, pageSize } = await listRequestsAdmin({ status, page });
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const href = (s: string, p = 1) => `/admin/enrolments?status=${s}${p > 1 ? `&page=${p}` : ""}`;
  return (
    <>
      <PageHeader title="Enrolment requests" description="Students who pressed “Enrol on WhatsApp”. They may not have sent the message. Collect the payment, then activate their access." />
      <nav aria-label="Request status" className="mb-6 flex flex-wrap gap-2">
        {TABS.map((t) => {
          const active = t.value === status;
          return (
            <Link
              key={t.value}
              href={href(t.value)}
              aria-current={active ? "page" : undefined}
              className={cn("inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-semibold", active ? "border-navy-900 bg-navy-900 text-white" : "border-navy-200 bg-white text-navy-900 hover:bg-navy-50")}
            >
              {t.label} <span className={cn("rounded-full px-2 text-xs", active ? "bg-white/15" : "bg-navy-50")}>{counts[t.value]}</span>
            </Link>
          );
        })}
      </nav>
      {rows.length === 0 ? (
        <EmptyState title="Nothing here" description={status === "new" ? "No new requests. Students appear here when they press “Enrol on WhatsApp”." : "No requests with this status."} />
      ) : (
        <ul className="grid gap-4">
          {rows.map((r) => (
            <li key={r.id} className="rounded-2xl border border-navy-100 bg-white p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-lg font-bold"><Link href={`/admin/students/${r.student.id}`} className="underline-offset-4 hover:underline">{r.student.name}</Link></h2>
                <p className="text-sm text-slate-600">
                  <time dateTime={r.lastClickedAt}>{formatDateTime(r.lastClickedAt)}</time>{r.clicks > 1 && ` · pressed ${r.clicks} times`}
                </p>
              </div>
              <p className="mt-1 text-[15px] text-navy-900">Wants: <strong>{r.course.title}</strong>{r.student.city && <span className="text-slate-600"> · {r.student.city}</span>}</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {r.student.mobile && <a href={`tel:${r.student.mobile.replace(/\s/g, "")}`} className={linkClass}><Phone className="h-4 w-4" aria-hidden /> {r.student.mobile}</a>}
                {normalizeIndianNumber(r.student.mobile) && (
                  <a href={buildWhatsAppLink(r.student.mobile, `Hello ${r.student.name}, this is Aimers. You asked to enrol in ${r.course.title}. Can we help you complete it?`)} target="_blank" rel="noopener noreferrer" className={linkClass}>
                    <WhatsAppIcon className="h-4 w-4" /> WhatsApp
                  </a>
                )}
                {r.student.email && <a href={`mailto:${r.student.email}`} className={linkClass}><Mail className="h-4 w-4" aria-hidden /> {r.student.email}</a>}
              </div>
              {r.student.needsConsent && (
                <p className="mt-2 rounded-xl border border-gold-300 bg-gold-50 p-3 text-sm text-navy-900"><strong>Under 18:</strong> parent or guardian hasn&rsquo;t confirmed yet. Get their confirmation before giving access.</p>
              )}
              {r.status !== "activated" && r.student.email && (
                <div className="mt-4 flex flex-wrap items-start gap-2">
                  <ButtonLink href={`/admin/payments/new?email=${encodeURIComponent(r.student.email)}&course=${r.course.id}`}>Activate access</ButtonLink>
                  <ActionButton action={setRequestStatusAction} fields={{ id: r.id, status: r.status === "new" ? "dismissed" : "new" }}>
                    {r.status === "new" ? "Dismiss" : "Move back to new"}
                  </ActionButton>
                </div>
              )}
            </li>
          ))}
        </ul>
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
