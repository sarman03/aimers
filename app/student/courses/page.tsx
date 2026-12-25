import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { EnrolmentStatus } from "@/components/features/payments/enrolment-status";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { requireRole } from "@/lib/auth/session";
import { listMySeries } from "@/lib/exams/my-series";
import { isLifetime } from "@/lib/access-end";
import { formatDate } from "@/lib/format";
import { listMyEnrolments, type EnrolmentState } from "@/lib/payments/student";

export const instant = false;

type Item = { key: string; href: string; title: string; line: string; until: string; state: EnrolmentState; daysLeft: number };

function Items({ id, title, items }: { id: string; title: string; items: Item[] }) {
  if (items.length === 0) return null;
  return (
    <section aria-labelledby={id} className="mt-8">
      <h2 id={id} className="text-xl font-bold">{title}</h2>
      <ul className="mt-4 grid gap-4 md:grid-cols-2">
        {items.map((e) => (
          <li key={e.key} className="relative rounded-2xl border border-navy-100 bg-white p-5 transition hover:border-gold-300 hover:shadow-md">
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-lg font-bold text-navy-900"><Link href={e.href} className="after:absolute after:inset-0">{e.title}</Link></h3>
              <EnrolmentStatus state={e.state} daysLeft={e.daysLeft} />
            </div>
            <p className="mt-1 text-sm text-slate-600">{e.line}</p>
            <p className="mt-3 inline-flex items-center gap-1.5 text-sm text-slate-700">
              <CalendarDays aria-hidden className="h-4 w-4 text-gold-700" />
              {isLifetime(e.until) ? "Lifetime access" : `${e.state === "expired" ? "Ended" : "Valid until"} ${formatDate(e.until)}`}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default async function MyCoursesPage() {
  const user = await requireRole(["student"], "/student/courses");
  const [enrolments, series] = await Promise.all([listMyEnrolments(user.id), listMySeries(user.id)]);
  const items = enrolments.map((e) => ({
    isSeries: e.course.isSeries, courseId: e.course.id, key: e.id, href: `/student/courses/${e.id}`, title: e.course.title,
    line: e.course.isSeries ? "Tests, results and analysis" : e.batch.name, until: e.validUntil, state: e.state, daysLeft: e.daysLeft,
  }));
  // A series that comes with a course has no enrolment of its own. It replaces an ended one of the same series.
  const included = series.filter((s) => s.includedIn).map((s): Item => ({
    key: s.id, href: `/student/test-series/${s.id}`, title: s.title, line: `Included in ${s.includedIn}`, until: s.validUntil, state: "active", daysLeft: 0,
  }));
  const taken = items.filter((i) => i.isSeries && !included.some((s) => s.key === i.courseId));
  return (
    <>
      <h1 className="text-3xl font-extrabold">My courses</h1>
      {enrolments.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            title="You haven't joined a course or test series yet"
            description="Choose a course for classes and tests, or a test series for the tests only."
            action={<span className="flex flex-wrap justify-center gap-3"><ButtonLink href="/courses">Browse courses</ButtonLink><ButtonLink href="/test-series" variant="outline">See test series</ButtonLink></span>}
          />
        </div>
      ) : (
        <>
          <Items id="courses" title="Courses" items={items.filter((i) => !i.isSeries)} />
          <Items id="series" title="Test series" items={[...taken, ...included]} />
        </>
      )}
    </>
  );
}
