import { BarChart3, BookOpen, MessageSquareHeart, Presentation, CalendarClock, ClipboardCheck, FileText, GraduationCap, Inbox, Layers, LayoutTemplate, Library, Megaphone, Receipt, UserSquare, Users } from "lucide-react";
import { ComingSoonGrid } from "@/components/dashboard/coming-soon-grid";
import Link from "next/link";
import { PaymentsTable } from "@/components/admin/payments/payments-table";
import { countNewEnquiries } from "@/lib/admin/content/enquiries";
import { countNewFeedback } from "@/lib/admin/content/feedback";
import { paymentStats } from "@/lib/admin/payments/payments";
import { formatINR } from "@/lib/format";
import { requireRole } from "@/lib/auth/session";
import { requestNow } from "@/lib/classes/status";
import { StaffOverviewSections } from "@/components/reports/staff-overview";
import { staffOverview } from "@/lib/reports/overview";

// The page reads the session to guard the route; see the layout.
export const instant = false;

export default async function AdminHome() {
  const user = await requireRole(["admin"], "/admin");
  const [newEnquiries, newFeedback, stats, overview] = await Promise.all([
    countNewEnquiries(),
    countNewFeedback(),
    paymentStats(),
    staffOverview({ id: user.id, role: user.role }, new Date(requestNow())),
  ]);
  return (
    <>
      <h1 className="text-3xl font-extrabold">Welcome, {user.name.split(" ")[0]}</h1>
      <p className="mt-2 text-slate-600">Manage Aimers from here.</p>
      <dl className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Revenue today", formatINR(stats.revenueToday / 100)],
          ["Revenue this month", formatINR(stats.revenueMonth / 100)],
          ["Active enrolments", String(stats.activeEnrolments)],
          ["Published tests", String(overview.published)],
        ].map(([k, v]) => (
          <div key={k} className="rounded-2xl border border-navy-100 bg-white p-5">
            <dt className="text-sm font-semibold text-slate-600">{k}</dt>
            <dd className="mt-1 text-3xl font-extrabold text-navy-900">{v}</dd>
          </div>
        ))}
      </dl>
      <StaffOverviewSections o={overview} testsBase="/admin/tests" />
      {stats.recent.length > 0 && (
        <section aria-labelledby="recent-payments" className="mt-8">
          <div className="mb-3 flex items-center justify-between gap-4">
            <h2 id="recent-payments" className="text-lg font-bold">Recent payments</h2>
            <Link href="/admin/payments" className="inline-flex min-h-11 items-center text-sm font-semibold text-gold-700">All payments →</Link>
          </div>
          <PaymentsTable rows={stats.recent} caption="Recent payments" />
        </section>
      )}
      <ComingSoonGrid
        items={[
  { title: "Exam categories", description: "PAU CET, PPMET and the other exam groups.", icon: GraduationCap, href: "/admin/exam-categories" },
  { title: "Subjects & chapters", description: "Subjects, chapters and topics.", icon: Layers, href: "/admin/subjects" },
  { title: "Courses & batches", description: "Catalogue, prices and batches.", icon: BookOpen, href: "/admin/courses" },
  { title: "Faculty", description: "Teacher profiles and photos.", icon: UserSquare, href: "/admin/faculty" },
  { title: "Teachers", description: "Teacher logins, batches and subjects.", icon: Presentation, href: "/admin/teachers" },
  { title: "Students", description: "Accounts, enrolments and consent.", icon: Users, href: "/admin/students" },
  { title: "Payments", description: "Online and offline payments, receipts and CSV export.", icon: Receipt, href: "/admin/payments" },
  { title: "Live classes", description: "Schedule classes and Meet links.", icon: CalendarClock, href: "/admin/classes" },
  { title: "Study materials", description: "PDF notes and papers for your batches.", icon: FileText, href: "/admin/materials" },
  { title: "Question bank", description: "Questions for tests, with CSV and Excel import.", icon: Library, href: "/admin/questions" },
  { title: "Tests", description: "Build, publish and review tests.", icon: ClipboardCheck, href: "/admin/tests" },
  { title: "Reports", description: "Batch results, subject accuracy and who needs attention.", icon: BarChart3, href: "/admin/reports" },
  { title: "Website content", description: "Homepage text, FAQs, resources and testimonials.", icon: LayoutTemplate, href: "/admin/website" },
  { title: "Announcements", description: "Notices on the website and student dashboards.", icon: Megaphone, href: "/admin/announcements" },
  { title: "Enquiries", description: newEnquiries === 1 ? "1 new enquiry." : `${newEnquiries} new enquiries.`, icon: Inbox, href: "/admin/enquiries" },
  { title: "Feedback", description: newFeedback === 1 ? "1 new piece of feedback." : `${newFeedback} new feedback.`, icon: MessageSquareHeart, href: "/admin/feedback" },
]}
      />
    </>
  );
}
