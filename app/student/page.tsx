import Link from "next/link";
import { BookOpen, CalendarClock, ClipboardCheck, FileText, Receipt, UserRound } from "lucide-react";
import { ComingSoonGrid } from "@/components/dashboard/coming-soon-grid";
import { enrolmentStateLabel } from "@/components/features/payments/enrolment-status";
import { needsGuardianConsent, todayInIndia } from "@/lib/auth/age";
import { requireRole } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import { listMyEnrolments } from "@/lib/payments/student";

// The page reads the session to guard the route; see the layout.
export const instant = false;

export default async function StudentHome() {
  const user = await requireRole(["student"], "/student");
  const waiting = needsGuardianConsent(
    { role: user.role, dateOfBirth: user.dateOfBirth, guardianConsentAt: user.guardianConsentAt },
    todayInIndia(),
  );
  const enrolments = await listMyEnrolments(user.id);
  const live = enrolments.filter((e) => e.state === "active" || e.state === "expiring");
  const expiring = enrolments.filter((e) => e.state === "expiring");
  return (
    <>
      <h1 className="text-3xl font-extrabold">Welcome, {user.name.split(" ")[0]}</h1>
      <p className="mt-2 text-slate-600">This is your Aimers dashboard. Your courses, classes and tests will appear here.</p>
      {waiting && (
        <p className="mt-6 rounded-2xl border border-gold-300 bg-gold-50 p-4 text-sm text-navy-900">
          <strong>Waiting for your parent or guardian&apos;s confirmation.</strong> We&apos;ve emailed them a link. You can
          explore free content now; buying a course needs their confirmation.
        </p>
      )}
      {expiring.length > 0 && (
        <ul className="mt-6 space-y-2">
          {expiring.map((e) => (
            <li key={e.id} className="rounded-2xl border border-gold-300 bg-gold-50 p-4 text-sm text-navy-900">
              <strong>{e.course.title}:</strong> {enrolmentStateLabel(e.state, e.daysLeft).toLowerCase()} ({formatDate(e.validUntil)}).{" "}
              {e.course.slug && <Link href={`/student/checkout/${e.course.slug}`} className="font-semibold underline underline-offset-4">Renew access</Link>}
            </li>
          ))}
        </ul>
      )}
      <ComingSoonGrid
        items={[
          {
            title: "My courses",
            description: live.length === 0 ? "You haven't joined a course yet." : live.length === 1 ? "1 active course." : `${live.length} active courses.`,
            icon: BookOpen,
            href: live.length === 0 ? "/courses" : "/student/courses",
          },
          { title: "Live classes", description: "Your timetable and Join links.", icon: CalendarClock },
          { title: "Tests & results", description: "Chapter-wise and full-length tests.", icon: ClipboardCheck },
          { title: "Study material", description: "Notes and previous-year papers.", icon: FileText },
          { title: "Payments", description: "Payment history and receipts.", icon: Receipt, href: "/student/payments" },
          { title: "Profile", description: "Your details and preferences.", icon: UserRound },
        ]}
      />
    </>
  );
}
