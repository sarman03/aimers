import Link from "next/link";
import { BarChart3, BookOpen, CalendarClock, ClipboardCheck, FileText, MonitorPlay } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { SectionHead } from "@/components/dashboard/section-head";
import { WelcomePanel } from "@/components/dashboard/welcome-panel";
import { enrolmentStateLabel } from "@/components/features/payments/enrolment-status";
import { requireRole } from "@/lib/auth/session";
import { formatDate, formatDay, formatTime } from "@/lib/format";
import { PayInstalment, planNotice } from "@/components/features/payments/pay-instalment";
import { listPlans } from "@/lib/payments/instalments";
import { listMyEnrolments } from "@/lib/payments/student";
import { AnnouncementList } from "@/components/features/announcements/announcement-list";
import { ClassCard } from "@/components/features/classes/class-card";
import { nextClassForStudent } from "@/lib/classes/student";
import { requestNow } from "@/lib/classes/status";
import { listStudentAnnouncements } from "@/lib/dashboard/announcements";
import { TestCard } from "@/components/exams/student-tests";
import { listStudentTests } from "@/lib/exams/views";

const SHORTCUTS = [
  { href: "/student/courses", label: "My courses", icon: BookOpen },
  { href: "/student/classes", label: "Live classes", icon: CalendarClock },
  { href: "/student/lectures", label: "Recorded lectures", icon: MonitorPlay },
  { href: "/student/tests", label: "Tests & results", icon: ClipboardCheck },
  { href: "/student/materials", label: "Study material", icon: FileText },
  { href: "/student/performance", label: "Performance", icon: BarChart3 },
];

// The page reads the session to guard the route; see the layout.
export const instant = false;

export default async function StudentHome() {
  const user = await requireRole(["student"], "/student");
  const nowMs = requestNow();
  const [enrolments, nextClass, announcements, tests, plans] = await Promise.all([
    listMyEnrolments(user.id),
    nextClassForStudent(user.id, new Date(nowMs)),
    listStudentAnnouncements(user.id, 3, new Date(nowMs)),
    listStudentTests(user.id, new Date(nowMs)),
    listPlans({ student: user.id, status: "active" }, new Date(nowMs)),
  ]);
  // Tests to do: running, open, then upcoming.
  const RANK: Record<string, number> = { in_progress: 0, open: 1, upcoming: 2 };
  const toDo = tests.filter((t) => t.state in RANK).sort((a, b) => RANK[a.state] - RANK[b.state]).slice(0, 3);
  const live = enrolments.filter((e) => e.state === "active" || e.state === "expiring");
  const seriesOnly = live.length > 0 && live.every((e) => e.course.isSeries);
  const enrolled = live.some((e) => e.course.isSeries) ? (seriesOnly ? "Active test series" : "Courses and test series") : live.length === 1 ? "Active course" : "Active courses";
  const expiring = enrolments.filter((e) => e.state === "expiring");
  const openTests = tests.filter((t) => t.state === "open" || t.state === "in_progress").length;
  const taken = tests.filter((t) => t.latest !== null).length;
  return (
    <>
      <WelcomePanel
        title={`Welcome, ${user.name.split(" ")[0]}`}
        text="Your courses, classes, tests and results, all in one place."
        stats={[
          { label: enrolled, value: live.length },
          { label: openTests === 1 ? "Test open now" : "Tests open now", value: openTests },
          { label: "Next live class", value: nextClass ? formatTime(nextClass.startAt) : "None", hint: nextClass ? formatDay(nextClass.startAt) : undefined },
          { label: taken === 1 ? "Test taken" : "Tests taken", value: taken },
        ]}
      />
      {plans.some(planNotice) && (
        <ul aria-label="Instalments" className="mt-6 space-y-2">
          {plans.filter(planNotice).map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-gold-300 bg-gold-50 p-5 text-[15px] text-navy-900">
              <span className="max-w-3xl"><strong>{p.courses}:</strong> {planNotice(p)} <Link href="/student/payments" className="whitespace-nowrap font-semibold underline underline-offset-4">See details</Link></span>
              <PayInstalment p={p} student={user} />
            </li>
          ))}
        </ul>
      )}
      {expiring.length > 0 && (
        <ul className="mt-6 space-y-2">
          {expiring.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-gold-300 bg-gold-50 p-5 text-[15px] text-navy-900">
              <span><strong>{e.course.title}:</strong> {enrolmentStateLabel(e.state, e.daysLeft).toLowerCase()} ({formatDate(e.validUntil)}).</span>
              {e.course.slug && !e.followsExam && <ButtonLink href={`/student/enrol/${e.course.slug}`} size="sm">Renew access</ButtonLink>}
            </li>
          ))}
        </ul>
      )}
      {live.length === 0 && !enrolments.some((e) => e.state === "paused") && (
        <section aria-labelledby="no-course" className="mt-6 flex flex-col gap-4 rounded-[20px] border border-navy-100 bg-white p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-gold-200"><BookOpen aria-hidden className="h-5 w-5" /></span>
            <div>
              <h2 id="no-course" className="font-display text-xl font-bold text-navy-900">You haven&apos;t joined a course yet</h2>
              <p className="mt-1 text-[15px] text-slate-600">Pick your exam and join a course to get live classes, study material and tests.</p>
            </div>
          </div>
          <ButtonLink href="/courses" className="shrink-0">Explore courses</ButtonLink>
        </section>
      )}
      {(nextClass || announcements.length > 0) && (
        <div className="mt-10 grid gap-8 lg:grid-cols-2">
          {nextClass && (
            <section aria-labelledby="next-class">
              <SectionHead id="next-class" title="Next live class" href="/student/classes" linkLabel="Timetable" />
              <ClassCard c={nextClass} serverNow={nowMs} />
            </section>
          )}
          {announcements.length > 0 && (
            <section aria-labelledby="latest-announcements">
              <SectionHead id="latest-announcements" title="Announcements" href="/student/announcements" linkLabel="All" />
              <AnnouncementList items={announcements} headingLevel={3} />
            </section>
          )}
        </div>
      )}
      {toDo.length > 0 && (
        <section aria-labelledby="tests-to-do" className="mt-10">
          <SectionHead id="tests-to-do" title="Tests" href="/student/tests" linkLabel="All tests" />
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{toDo.map((t) => <TestCard key={t.id} t={t} />)}</ul>
        </section>
      )}
      <section aria-labelledby="shortcuts" className="mt-10">
        <SectionHead id="shortcuts" title="Go to" />
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {SHORTCUTS.map(({ href, label, icon: Icon }) => (
            <li key={href}>
              <Link
                href={href}
                className="group flex h-full flex-col gap-3 rounded-[20px] border border-navy-100 bg-white p-4 transition duration-300 hover:-translate-y-0.5 hover:border-gold-300 hover:shadow-[0_20px_40px_-24px_rgb(11_31_58/0.35)]"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-900 text-gold-200 transition group-hover:bg-gold-400 group-hover:text-night">
                  <Icon aria-hidden className="h-5 w-5" />
                </span>
                <span className="font-display text-[15px] font-bold text-navy-900">{label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
