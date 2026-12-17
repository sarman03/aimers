import Link from "next/link";
import { BookOpen, CalendarClock, ClipboardCheck, FileText, Receipt, UserRound } from "lucide-react";
import { ComingSoonGrid } from "@/components/dashboard/coming-soon-grid";
import { enrolmentStateLabel } from "@/components/features/payments/enrolment-status";
import { needsGuardianConsent, todayInIndia } from "@/lib/auth/age";
import { requireRole } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import { listMyEnrolments } from "@/lib/payments/student";
import { AnnouncementList } from "@/components/features/announcements/announcement-list";
import { ClassCard } from "@/components/features/classes/class-card";
import { nextClassForStudent } from "@/lib/classes/student";
import { requestNow } from "@/lib/classes/status";
import { listStudentAnnouncements } from "@/lib/dashboard/announcements";

// The page reads the session to guard the route; see the layout.
export const instant = false;

export default async function StudentHome() {
  const user = await requireRole(["student"], "/student");
  const waiting = needsGuardianConsent(
    { role: user.role, dateOfBirth: user.dateOfBirth, guardianConsentAt: user.guardianConsentAt },
    todayInIndia(),
  );
  const nowMs = requestNow();
  const [enrolments, nextClass, announcements] = await Promise.all([
    listMyEnrolments(user.id),
    nextClassForStudent(user.id, new Date(nowMs)),
    listStudentAnnouncements(user.id, 3, new Date(nowMs)),
  ]);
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
      {(nextClass || announcements.length > 0) && (
        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          {nextClass && (
            <section aria-labelledby="next-class">
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 id="next-class" className="text-lg font-bold">Next live class</h2>
                <Link href="/student/classes" className="inline-flex min-h-11 items-center text-sm font-semibold text-gold-700">Timetable →</Link>
              </div>
              <ClassCard c={nextClass} serverNow={nowMs} />
            </section>
          )}
          {announcements.length > 0 && (
            <section aria-labelledby="latest-announcements">
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 id="latest-announcements" className="text-lg font-bold">Announcements</h2>
                <Link href="/student/announcements" className="inline-flex min-h-11 items-center text-sm font-semibold text-gold-700">All →</Link>
              </div>
              <AnnouncementList items={announcements} headingLevel={3} />
            </section>
          )}
        </div>
      )}
      <ComingSoonGrid
        items={[
          {
            title: "My courses",
            description: live.length === 0 ? "You haven't joined a course yet." : live.length === 1 ? "1 active course." : `${live.length} active courses.`,
            icon: BookOpen,
            href: live.length === 0 ? "/courses" : "/student/courses",
          },
          { title: "Live classes", description: nextClass ? "See your timetable and join classes." : "Your timetable and Join links.", icon: CalendarClock, href: "/student/classes" },
          { title: "Tests & results", description: "Chapter-wise and full-length tests.", icon: ClipboardCheck, href: "/student/tests" },
          { title: "Study material", description: "Notes and previous years' papers.", icon: FileText, href: "/student/materials" },
          { title: "Payments", description: "Payment history and receipts.", icon: Receipt, href: "/student/payments" },
          { title: "Profile", description: "Your details and preferences.", icon: UserRound },
        ]}
      />
    </>
  );
}
