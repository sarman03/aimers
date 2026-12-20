import Link from "next/link";
import { CalendarClock, ClipboardCheck, PlayCircle, UserRound, Video } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";
import { formatDateTime } from "@/lib/format";
import type { ClassView } from "@/lib/classes/student";
import { ApprovalChip, AttendanceMarkChip, ClassStatus } from "./class-status";
import { JoinButton } from "./join-button";

export function ClassCard({ c, serverNow, showJoin = true, headingLevel = 3, teacherView = false, attendanceHref, manageHref }: {
  c: ClassView; serverNow: number; showJoin?: boolean; headingLevel?: 2 | 3; teacherView?: boolean;
  /** Staff: where this class's attendance sheet is. Shown once the class has started. */
  attendanceHref?: string;
  /** A teacher's own class: where they reschedule or cancel it. */
  manageHref?: string;
}) {
  const approved = c.approval === "approved";
  const started = approved && (c.status === "live" || c.status === "completed");
  const canJoin = approved && showJoin && c.status !== "cancelled" && c.status !== "completed";
  const recording = !teacherView && c.recordingId && c.status !== "cancelled" ? c.recordingId : null;
  const H = headingLevel === 2 ? "h2" : "h3";
  const where = [c.subject, c.chapter, c.topic].filter(Boolean).join(" › ");
  const titleId = `class-${c.id}`;
  return (
    <article aria-labelledby={titleId} className="rounded-2xl border border-navy-100 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <H id={titleId} className="text-base font-bold text-navy-900">{c.title}</H>
          {where && <p className="mt-0.5 text-sm text-slate-600">{where}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {c.myMark && c.status !== "cancelled" && <AttendanceMarkChip mark={c.myMark} />}
          {approved || c.status === "cancelled" ? <ClassStatus status={c.status} /> : <ApprovalChip approval={c.approval} />}
        </div>
      </div>
      <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-700">
        <span className="inline-flex items-center gap-1.5"><CalendarClock aria-hidden className="h-4 w-4 text-gold-700" />{formatDateTime(c.startAt)} · {c.durationMin} min</span>
        {c.teacher && <span className="inline-flex items-center gap-1.5"><UserRound aria-hidden className="h-4 w-4 text-gold-700" />{c.teacher}</span>}
      </p>
      {teacherView && c.batches.length > 0 && <p className="mt-1 text-sm text-slate-600">{c.batches.join(", ")}</p>}
      {c.previousStartAt.length > 0 && c.status !== "cancelled" && (
        <p className="mt-1 text-sm text-gold-700">Moved from {formatDateTime(c.previousStartAt[c.previousStartAt.length - 1])}</p>
      )}
      {c.status === "cancelled" && <p className="mt-2 text-sm font-semibold text-red-800">This class was cancelled{c.cancelReason ? `: ${c.cancelReason}` : "."}</p>}
      {c.approval === "pending" && c.status !== "cancelled" && <p className="mt-2 text-sm text-slate-600">Students can&rsquo;t see it until the admin approves it.</p>}
      {c.approval === "declined" && <p className="mt-2 text-sm font-semibold text-red-800">The admin didn&rsquo;t approve this class{c.declineReason ? `: ${c.declineReason}` : "."}</p>}
      {c.notes && c.status !== "cancelled" && <p className="mt-2 whitespace-pre-line text-sm text-slate-700">{c.notes}</p>}
      {canJoin || (attendanceHref && started) || recording || manageHref ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {manageHref && (
            <Link href={manageHref} className={buttonClasses({ variant: "outline" })}>
              Manage<span className="sr-only">: {c.title}</span>
            </Link>
          )}
          {attendanceHref && started && (
            <Link href={attendanceHref} className={buttonClasses({ variant: c.attendanceTaken ? "outline" : "secondary" })}>
              <ClipboardCheck aria-hidden className="h-4 w-4" />
              {c.attendanceTaken ? "View attendance" : "Take attendance"}<span className="sr-only">: {c.title}</span>
            </Link>
          )}
          {canJoin && <JoinOrOpen c={c} serverNow={serverNow} teacherView={teacherView} />}
          {recording && (
            <Link href={`/student/lectures/${recording}`} className={buttonClasses({ variant: canJoin ? "outline" : "primary" })}>
              <PlayCircle aria-hidden className="h-4 w-4" /> Watch recording<span className="sr-only">: {c.title}</span>
            </Link>
          )}
        </div>
      ) : null}
    </article>
  );
}

function JoinOrOpen({ c, serverNow, teacherView }: { c: ClassView; serverNow: number; teacherView: boolean }) {
  if (!teacherView) return <JoinButton classId={c.id} title={c.title} opensAt={c.opensAt} endAt={c.endAt} serverNow={serverNow} />;
  return (
    <a href={`/api/classes/${c.id}/join`} target="_blank" rel="noopener noreferrer" className={buttonClasses({ variant: "outline" })}>
      <Video aria-hidden className="h-4 w-4" /> Open meeting<span className="sr-only">: {c.title} (opens in a new tab)</span>
    </a>
  );
}
