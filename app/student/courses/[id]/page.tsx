import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CalendarClock, ClipboardCheck, FileText, MonitorPlay } from "lucide-react";
import { SeriesScheduleView } from "@/components/exams/series-schedule";
import { ComingSoonGrid } from "@/components/dashboard/coming-soon-grid";
import { EnrolmentStatus } from "@/components/features/payments/enrolment-status";
import { ButtonLink } from "@/components/ui/button";
import { ScheduleView } from "@/components/plan/schedule-view";
import { studentSchedule } from "@/lib/content/schedule";
import { requireRole } from "@/lib/auth/session";
import { accessEnd } from "@/lib/access-end";
import { formatDate } from "@/lib/format";
import { PayInstalment, planNotice } from "@/components/features/payments/pay-instalment";
import { listPlans } from "@/lib/payments/instalments";
import { getMyEnrolment } from "@/lib/payments/student";

export const instant = false;

export default async function MyCoursePage({ params, searchParams }: PageProps<"/student/courses/[id]">) {
  const { id } = await params;
  const user = await requireRole(["student"], `/student/courses/${id}`);
  const e = await getMyEnrolment(user.id, id);
  if (!e) notFound();
  const paid = (await searchParams).done === "paid";
  const usable = e.state === "active" || e.state === "expiring";
  // An open series has its own page, with the schedule and its tests. An ended one stays here, to renew.
  if (e.course.isSeries && usable && !paid) redirect(`/student/test-series/${e.course.id}`);
  const plan = e.state === "paused" ? (await listPlans({ student: user.id, status: "active" })).find((p) => p.batchIds.includes(e.batch.id)) : undefined;
  const schedule = usable && !e.course.isSeries ? await studentSchedule({ course: e.course.id, batch: e.batch.id, isSeries: false }) : null;
  return (
    <>
      {paid && (
        <p role="status" className="mb-6 rounded-xl bg-emerald-50 p-4 font-semibold text-emerald-800">
          Payment successful. Your course is active. We&rsquo;ve emailed you the details.
        </p>
      )}
      <nav aria-label="Breadcrumb" className="text-sm text-slate-600">
        <Link href="/student/courses" className="font-semibold text-navy-800 underline-offset-4 hover:underline">My courses</Link> / {e.course.title}
      </nav>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-extrabold">{e.course.title}</h1>
        <EnrolmentStatus state={e.state} daysLeft={e.daysLeft} />
      </div>
      <dl className="mt-6 grid gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:grid-cols-3">
        {e.course.isSeries ? (
          <div><dt className="text-sm text-slate-600">You have</dt><dd className="font-semibold text-navy-900">Test series: its tests, results and analysis</dd></div>
        ) : (<>
        <div><dt className="text-sm text-slate-600">Batch</dt><dd className="font-semibold text-navy-900">{e.batch.name}</dd></div>
        <div><dt className="text-sm text-slate-600">Batch starts</dt><dd className="font-semibold text-navy-900">{formatDate(e.batch.startDate)}</dd></div>
        </>)}
        <div><dt className="text-sm text-slate-600">{e.state === "expired" ? "Ended on" : "Valid until"}</dt><dd className="font-semibold text-navy-900">{accessEnd(e.validUntil)}</dd></div>
      </dl>
      {!usable && (
        <div className="mt-6 rounded-xl border border-gold-300 bg-gold-50 p-4 text-sm text-navy-900">
          {e.state === "expired" ? (
            <>
              <p className="font-bold">Your access to this {e.course.isSeries ? "test series" : "course"} has ended.</p>
              {e.course.slug && <ButtonLink href={`/student/enrol/${e.course.slug}`} size="sm" className="mt-3">Renew access</ButtonLink>}
            </>
          ) : e.state === "paused" ? (
            <>
              <p className="font-bold">{(plan && planNotice(plan)) ?? "Your access is paused because an instalment is late."}</p>
              <p className="mt-1">Your results and progress are safe.</p>
              {plan && <div className="mt-3"><PayInstalment p={plan} student={user} /></div>}
            </>
          ) : (
            <p className="font-bold">This enrolment is {e.state}. Contact us if you think this is a mistake.</p>
          )}
        </div>
      )}
      {usable && (
        <ComingSoonGrid
          items={[
            { title: "Live classes", description: "Your timetable and Join links.", icon: CalendarClock, href: "/student/classes" },
            { title: "Recorded lectures", description: "Watch past lectures at your own pace.", icon: MonitorPlay, href: `/student/lectures?course=${e.course.id}` },
            { title: "Study material", description: "Notes and previous-year papers.", icon: FileText, href: `/student/materials?course=${e.course.id}` },
            { title: "Tests", description: "Chapter-wise and full-length tests.", icon: ClipboardCheck, href: "/student/tests" },
          ].filter((x) => !e.course.isSeries || x.href === "/student/tests")}
        />
      )}
      {schedule && (schedule.entries.length > 0 || e.course.schedule.images.length > 0) && (
        <section aria-labelledby="schedule" className="mt-10 max-w-4xl">
          <h2 id="schedule" className="mb-3 text-xl font-bold">Schedule</h2>
          {schedule.entries.length > 0 && <ScheduleView schedule={schedule} />}
          {e.course.schedule.images.length > 0 && <div className="mt-6"><SeriesScheduleView title={e.course.title} schedule={e.course.schedule} /></div>}
        </section>
      )}
    </>
  );
}
