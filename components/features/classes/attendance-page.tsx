import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/admin/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import type { AdminFormState } from "@/lib/admin/form-data";
import type { Role } from "@/lib/auth/roles";
import { requireRole } from "@/lib/auth/session";
import { attendanceSheet, LATE_AFTER_MIN } from "@/lib/classes/attendance";
import { requestNow } from "@/lib/classes/status";
import { formatDateTime } from "@/lib/format";
import { AttendanceForm } from "./attendance-form";

const crumb = "font-semibold text-navy-800 underline-offset-4 hover:underline";

type Action = (prev: AdminFormState, fd: FormData) => Promise<AdminFormState>;

/** The attendance sheet for one class, for the teacher of the class or an admin. */
export async function AttendancePage({ role, back, backLabel, classHref, classId, action }: {
  role: Extract<Role, "teacher" | "admin">; back: string; backLabel: string; classId: string; action: Action;
  /** Where the class's own page is, if the role has one. */
  classHref?: string;
}) {
  const user = await requireRole([role], back);
  const sheet = await attendanceSheet({ id: user.id, role: user.role }, classId, new Date(requestNow()));
  if (!sheet) notFound();
  const { cls } = sheet;
  const when = `${formatDateTime(cls.startAt)}, ${cls.durationMin} min`;
  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-3 text-sm text-slate-600 [overflow-wrap:anywhere]">
        <Link href={back} className={crumb}>{backLabel}</Link>
        {" / "}{classHref ? <Link href={classHref} className={crumb}>{cls.title}</Link> : cls.title} / Attendance
      </nav>
      <PageHeader
        title="Attendance"
        description={[cls.title, cls.subject].filter(Boolean).join(", ") + `. ${when}.` + (cls.batches.length ? ` ${cls.batches.join(", ")}.` : "")}
      />

      {sheet.closedReason ? (
        <p role="status" className="rounded-2xl border border-gold-300 bg-gold-50 p-4 text-sm font-semibold text-navy-900">{sheet.closedReason}</p>
      ) : sheet.rows.length === 0 ? (
        <EmptyState title="No students in this class" description="Students enrolled in the class's batches appear here." />
      ) : (
        <>
          <div className="mb-6 rounded-2xl bg-white p-4 text-sm text-slate-700 ring-1 ring-navy-100">
            {sheet.takenAt ? (
              <p><span className="font-semibold text-navy-900">Saved {formatDateTime(sheet.takenAt)}</span>{sheet.takenBy ? ` by ${sheet.takenBy}` : ""}. You can change it and save again.</p>
            ) : (
              <p><span className="font-semibold text-navy-900">Not saved yet.</span> We&rsquo;ve filled it in from Join clicks: on time is present, more than {LATE_AFTER_MIN} minutes after the start is late, no click is absent. Check it against who was in the meeting, then save.</p>
            )}
          </div>
          <AttendanceForm action={action} classId={cls.id} rows={sheet.rows} />
        </>
      )}
    </>
  );
}
