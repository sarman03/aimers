import Link from "next/link";
import { notFound } from "next/navigation";
import { CancelForm, RescheduleForm } from "@/components/admin/classes/change-forms";
import { ApprovalChip, ClassStatus } from "@/components/features/classes/class-status";
import { getClassAdmin, PLATFORM_LABELS } from "@/lib/admin/classes/classes";
import { requireRole } from "@/lib/auth/session";
import { ownClass } from "@/lib/classes/requests";
import { seriesInfo } from "@/lib/classes/series";
import { formatDateTime } from "@/lib/format";
import { teacherCancelAction, teacherRescheduleAction } from "../actions";

export const instant = false;

/** A class the teacher asked for: its state, and moving or cancelling it. */
export default async function TeacherClassPage({ params }: PageProps<"/teacher/classes/[id]">) {
  const { id } = await params;
  const user = await requireRole(["teacher"], `/teacher/classes/${id}`);
  const mine = await ownClass(user.id, id).catch(() => null);
  const c = mine ? await getClassAdmin(id) : null;
  if (!c) notFound();
  const series = await seriesInfo(id);
  const cancelled = c.displayStatus === "cancelled";
  const over = c.displayStatus === "completed";
  const waiting = c.approval === "pending";
  return (
    <>
      <nav aria-label="Breadcrumb" className="text-sm text-slate-600">
        <Link href="/teacher/classes" className="font-semibold text-navy-800 underline-offset-4 hover:underline">Class schedule</Link> / {c.title}
      </nav>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-extrabold">{c.title}</h1>
        {c.approval === "approved" || cancelled ? <ClassStatus status={c.displayStatus} /> : <ApprovalChip approval={c.approval} />}
      </div>
      <p className="mt-2 text-slate-700">
        {formatDateTime(c.startAt)} · {c.durationMin} min · {PLATFORM_LABELS[c.platform]}
        <span className="block text-sm text-slate-600">{[c.subject, c.chapter, c.topic].filter(Boolean).join(" › ")} · {c.batches.map((b) => b.label).join(", ")}</span>
        {series && <span className="block text-sm text-slate-600">Repeats: {series.summary}</span>}
        {cancelled && c.cancelReason && <span className="block text-sm text-red-800">Cancelled: {c.cancelReason}</span>}
        {c.approval === "declined" && <span className="block text-sm font-semibold text-red-800">The admin didn&rsquo;t approve this class{c.declineReason ? `: ${c.declineReason}` : "."}</span>}
        {waiting && !cancelled && <span className="block text-sm text-slate-600">Waiting for the admin&rsquo;s approval. Students can&rsquo;t see it yet.</span>}
      </p>

      {!cancelled && !over && c.approval !== "declined" && (
        <div className="mt-8 grid max-w-3xl gap-8">
          <section aria-labelledby="reschedule">
            <h2 id="reschedule" className="text-xl font-bold">Change the time</h2>
            <p className="mb-3 mt-1 text-sm text-slate-600">
              {waiting ? "The admin sees the new time on the request." : "Students in its batches get a dashboard notice and an email, and the admin is told."}
            </p>
            <RescheduleForm id={c.id} startInput={c.startInput} durationMin={c.durationMin} action={teacherRescheduleAction} admin={false} tellStudents={!waiting} series={series} />
          </section>
          <section aria-labelledby="cancel">
            <h2 id="cancel" className="text-xl font-bold">{waiting ? "Withdraw the request" : "Cancel the class"}</h2>
            <p className="mb-3 mt-1 text-sm text-slate-600">{waiting ? "The admin no longer needs to approve it." : "Students in its batches get a dashboard notice and an email, and the admin is told. This can't be undone."}</p>
            <CancelForm id={c.id} title={c.title} action={teacherCancelAction} tellStudents={!waiting} series={series} />
          </section>
        </div>
      )}
    </>
  );
}
