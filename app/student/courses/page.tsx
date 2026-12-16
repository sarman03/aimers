import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { EnrolmentStatus } from "@/components/features/payments/enrolment-status";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { requireRole } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import { listMyEnrolments } from "@/lib/payments/student";

export const instant = false;

export default async function MyCoursesPage() {
  const user = await requireRole(["student"], "/student/courses");
  const enrolments = await listMyEnrolments(user.id);
  return (
    <>
      <h1 className="text-3xl font-extrabold">My courses</h1>
      {enrolments.length === 0 ? (
        <div className="mt-8">
          <EmptyState title="You haven't joined a course yet" description="Browse our courses and choose a batch to get started." action={<ButtonLink href="/courses">Browse courses</ButtonLink>} />
        </div>
      ) : (
        <ul className="mt-8 grid gap-4 md:grid-cols-2">
          {enrolments.map((e) => (
            <li key={e.id} className="relative rounded-2xl border border-navy-100 bg-white p-5 transition hover:border-gold-300 hover:shadow-md">
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-lg font-bold text-navy-900">
                  <Link href={`/student/courses/${e.id}`} className="after:absolute after:inset-0">{e.course.title}</Link>
                </h2>
                <EnrolmentStatus state={e.state} daysLeft={e.daysLeft} />
              </div>
              <p className="mt-1 text-sm text-slate-600">{e.batch.name}</p>
              <p className="mt-3 inline-flex items-center gap-1.5 text-sm text-slate-700">
                <CalendarDays aria-hidden className="h-4 w-4 text-gold-700" />
                {e.state === "expired" ? "Ended" : "Valid until"} {formatDate(e.validUntil)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
