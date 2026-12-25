import { IndianRupee, Inbox, MessageSquareHeart, UserPlus } from "lucide-react";
import { SectionHead } from "@/components/dashboard/section-head";
import { WelcomePanel } from "@/components/dashboard/welcome-panel";
import Link from "next/link";
import { PaymentsTable } from "@/components/admin/payments/payments-table";
import { countNewEnquiries } from "@/lib/admin/content/enquiries";
import { countNewFeedback } from "@/lib/admin/content/feedback";
import { countFeesLate } from "@/lib/admin/payments/instalments";
import { paymentStats } from "@/lib/admin/payments/payments";
import { countNewRequests } from "@/lib/enrolments/requests";
import { formatINR } from "@/lib/format";
import { requireRole } from "@/lib/auth/session";
import { requestNow } from "@/lib/classes/status";
import { StaffOverviewSections } from "@/components/reports/staff-overview";
import { staffOverview } from "@/lib/reports/overview";

// The page reads the session to guard the route; see the layout.
export const instant = false;

export default async function AdminHome() {
  const user = await requireRole(["admin"], "/admin");
  const [newRequests, newEnquiries, newFeedback, feesLate, stats, overview] = await Promise.all([
    countNewRequests(),
    countNewEnquiries(),
    countNewFeedback(),
    countFeesLate(),
    paymentStats(),
    staffOverview({ id: user.id, role: user.role }, new Date(requestNow())),
  ]);
  const attention = [
    { label: "Enrolment requests", value: newRequests, href: "/admin/enrolments", icon: UserPlus, empty: "No new requests." },
    { label: "Late instalments", value: feesLate, href: "/admin/payments/due", icon: IndianRupee, empty: "Nobody is late.", waiting: `${feesLate === 1 ? "student is" : "students are"} late with an instalment` },
    { label: "New enquiries", value: newEnquiries, href: "/admin/enquiries", icon: Inbox, empty: "No new enquiries." },
    { label: "New feedback", value: newFeedback, href: "/admin/feedback", icon: MessageSquareHeart, empty: "No new feedback." },
  ];
  return (
    <>
      <WelcomePanel
        title={`Welcome, ${user.name.split(" ")[0]}`}
        text="Manage Aimers from here."
        stats={[
          { label: "Revenue today", value: formatINR(stats.revenueToday / 100) },
          { label: "Revenue this month", value: formatINR(stats.revenueMonth / 100) },
          { label: "Active enrolments", value: stats.activeEnrolments },
          { label: "Published tests", value: overview.published },
        ]}
      />

      <section aria-labelledby="attention" className="mt-10">
        <SectionHead id="attention" title="Needs attention" />
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {attention.map(({ label, value, href, icon: Icon, empty, waiting }) => (
            <li key={label}>
              <Link
                href={href}
                className="group flex items-center gap-4 rounded-[20px] border border-navy-100 bg-white p-5 transition duration-300 hover:-translate-y-0.5 hover:border-gold-300 hover:shadow-[0_20px_40px_-24px_rgb(11_31_58/0.35)]"
              >
                <span className={value > 0 ? "flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gold-300/25 text-gold-700" : "flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-mist text-slate-500"}>
                  <Icon aria-hidden className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-lg font-bold text-navy-900">{label}</span>
                  <span className="block text-sm text-slate-600">{value > 0 ? `${value} ${waiting ?? "waiting for a reply"}` : empty}</span>
                </span>
                <span className={value > 0 ? "font-display text-3xl font-bold tabular-nums text-navy-900" : "font-display text-3xl font-bold tabular-nums text-slate-300"}>{value}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <StaffOverviewSections o={overview} testsBase="/admin/tests" />

      {stats.recent.length > 0 && (
        <section aria-labelledby="recent-payments" className="mt-10">
          <SectionHead id="recent-payments" title="Recent payments" href="/admin/payments" linkLabel="All payments" />
          <PaymentsTable rows={stats.recent} caption="Recent payments" />
        </section>
      )}
    </>
  );
}
