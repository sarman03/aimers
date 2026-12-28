import Link from "next/link";
import { Mail, Phone } from "lucide-react";
import { PageHeader } from "@/components/admin/page-header";
import { Table, Td, Th } from "@/components/admin/table";
import { ActionButton } from "@/components/admin/students/action-button";
import { WhatsAppIcon } from "@/components/brand/whatsapp-icon";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { requireRole } from "@/lib/auth/session";
import { listRequestsAdmin, type RequestStatus } from "@/lib/enrolments/requests";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { buildWhatsAppLink, normalizeIndianNumber } from "@/lib/whatsapp";
import { setRequestStatusAction } from "./actions";

export const instant = false;

const TABS: { value: RequestStatus | "all"; label: string }[] = [
  { value: "all", label: "All" },
  { value: "new", label: "New" },
  { value: "activated", label: "Activated" },
  { value: "dismissed", label: "Dismissed" },
];
const STATUS: Record<RequestStatus, { label: string; className: string }> = {
  new: { label: "New", className: "bg-gold-50 text-gold-700 ring-gold-300/60" },
  activated: { label: "Activated", className: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  dismissed: { label: "Dismissed", className: "bg-slate-100 text-slate-700 ring-slate-200" },
};
const linkClass = "inline-flex min-h-8 items-center gap-1.5 rounded-lg font-semibold text-navy-900 underline-offset-4 hover:underline";

export default async function EnrolmentRequestsPage({ searchParams }: PageProps<"/admin/enrolments">) {
  await requireRole(["admin"], "/admin/enrolments");
  const sp = await searchParams;
  const status = TABS.find((t) => t.value === sp.status)?.value ?? "all";
  const page = Math.max(1, Number(sp.page ?? 1) || 1);
  const { rows, counts, total, pageSize } = await listRequestsAdmin({ status, page });
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const href = (s: string, p = 1) => `/admin/enrolments?status=${s}${p > 1 ? `&page=${p}` : ""}`;
  return (
    <>
      <PageHeader title="Enrolment requests" description="Students who pressed “Enrol”. They may not have sent the message. Collect the payment, then activate their access." />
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
              {t.label} <span className={cn("rounded-full px-2 text-xs", active ? "bg-white/15" : "bg-navy-50")}>{t.value === "all" ? counts.new + counts.activated + counts.dismissed : counts[t.value]}</span>
            </Link>
          );
        })}
      </nav>
      {rows.length === 0 ? (
        <EmptyState title="Nothing here" description={status === "all" ? "Students appear here when they press “Enrol”." : status === "new" ? "No new requests. Students appear here when they press “Enrol”." : "No requests with this status."} />
      ) : (
        <Table caption="Enrolment requests" head={<><Th>Student</Th><Th>Wants</Th><Th>Contact</Th><Th>Requested</Th><Th>Status</Th><Th>Actions</Th></>}>
          {rows.map((r) => (
            <tr key={r.id}>
              <Td>
                <Link href={`/admin/students/${r.student.id}`} className="font-semibold text-navy-900 underline-offset-4 hover:underline">{r.student.name}</Link>
                {r.student.city && <span className="block text-xs text-slate-600">{r.student.city}</span>}
              </Td>
              <Td className="min-w-36">
                {r.course.title}
                {r.course.isSeries && <span className="mt-1 block"><Badge tone="gold">Test series</Badge></span>}
              </Td>
              <Td className="min-w-60">
                <div className="flex flex-wrap gap-x-4">
                  {r.student.mobile && <a href={`tel:${r.student.mobile.replace(/\s/g, "")}`} className={cn(linkClass, "whitespace-nowrap")}><Phone className="h-4 w-4" aria-hidden /> {r.student.mobile}</a>}
                  {normalizeIndianNumber(r.student.mobile) && (
                    <a href={buildWhatsAppLink(r.student.mobile, `Hello ${r.student.name}, this is Aimers. You asked to enrol in ${r.course.title}. Can we help you complete it?`)} target="_blank" rel="noopener noreferrer" className={linkClass}>
                      <WhatsAppIcon className="h-4 w-4" /> WhatsApp
                    </a>
                  )}
                </div>
                {r.student.email && <a href={`mailto:${r.student.email}`} className={cn(linkClass, "[overflow-wrap:anywhere]")}><Mail className="h-4 w-4 shrink-0" aria-hidden /> {r.student.email}</a>}
              </Td>
              <Td className="min-w-28">
                <time dateTime={r.lastClickedAt}>{formatDateTime(r.lastClickedAt)}</time>
                {r.clicks > 1 && <span className="block text-xs text-slate-600">pressed {r.clicks} times</span>}
              </Td>
              <Td>
                <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset", STATUS[r.status].className)}>{STATUS[r.status].label}</span>
              </Td>
              <Td>
                {r.status !== "activated" && r.student.email ? (
                  <div className="flex flex-col items-start gap-2 whitespace-nowrap min-[1440px]:flex-row">
                    <ButtonLink href={`/admin/payments/new?email=${encodeURIComponent(r.student.email)}&course=${r.course.id}`}>Activate access</ButtonLink>
                    <ActionButton action={setRequestStatusAction} fields={{ id: r.id, status: r.status === "new" ? "dismissed" : "new" }}>
                      {r.status === "new" ? "Dismiss" : "Move back to new"}
                    </ActionButton>
                  </div>
                ) : "—"}
              </Td>
            </tr>
          ))}
        </Table>
      )}
      {pages > 1 && (
        <nav aria-label="Pages" className="mt-6 flex items-center justify-between gap-4 text-sm">
          {page > 1 ? <Link href={href(status, page - 1)} className="inline-flex min-h-11 items-center font-semibold text-gold-700">← Previous</Link> : <span />}
          <span className="text-slate-600">Page {page} of {pages} · {total} requests</span>
          {page < pages ? <Link href={href(status, page + 1)} className="inline-flex min-h-11 items-center font-semibold text-gold-700">Next →</Link> : <span />}
        </nav>
      )}
    </>
  );
}
