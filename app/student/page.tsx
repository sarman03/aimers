import Link from "next/link";
import { BarChart3, BookOpen, CalendarClock, ClipboardCheck, FileText, Receipt, UserRound } from "lucide-react";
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
import { TestCard } from "@/components/exams/student-tests";
import { listStudentTests } from "@/lib/exams/views";

// The page reads the session to guard the route; see the layout.
export const instant = false;

export default async function StudentHome() {
  const user = await requireRole(["student"], "/student");
  const waiting = needsGuardianConsent(
    { role: user.role, dateOfBirth: user.dateOfBirth, guardianConsentAt: user.guardianConsentAt },
    todayInIndia(),
  );
  const nowMs = requestNow();
  const [enrolments, nextClass, announcements, tests] = await Promise.all([
    listMyEnrolments(user.id),
    nextClassForStudent(user.id, new Date(nowMs)),
    listStudentAnnouncements(user.id, 3, new Date(nowMs)),
    listStudentTests(user.id, new Date(nowMs)),
  ]);
  // Tests to do: running, open, then upcoming.
  const RANK: Record<string, number> = { in_progress: 0, open: 1, upcoming: 2 };
  const toDo = tests.filter((t) => t.state in RANK).sort((a, b) => RANK[a.state] - RANK[b.state]).slice(0, 3);
  const live = enrolments.filter((e) => e.state === "active" || e.state === "expiring");
  const expiring = enrolments.filter((e) => e.state === "expiring");
  return (
    <>
      <h1 className="text-3xl font-extrabold">Welcome, {user.name.split(" ")[0]}</h1>
      <p className="mt-2 text-slate-600">Your courses, classes, tests and results, all in one place.</p>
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
      {toDo.length > 0 && (
        <section aria-labelledby="tests-to-do" className="mt-8">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 id="tests-to-do" className="text-lg font-bold">Tests</h2>
            <Link href="/student/tests" className="inline-flex min-h-11 items-center text-sm font-semibold text-gold-700">All tests →</Link>
          </div>
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{toDo.map((t) => <TestCard key={t.id} t={t} />)}</ul>
        </section>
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
          { title: "Performance", description: "Scores over time and accuracy by subject and chapter.", icon: BarChart3, href: "/student/performance" },
          { title: "Study material", description: "Notes and previous years' papers.", icon: FileText, href: "/student/materials" },
          { title: "Payments", description: "Payment history and receipts.", icon: Receipt, href: "/student/payments" },
          { title: "Profile", description: "Your details and preferences.", icon: UserRound },
        ]}
      />
    </>
  );
}
