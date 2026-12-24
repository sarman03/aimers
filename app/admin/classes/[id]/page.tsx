import Link from "next/link";
import { notFound } from "next/navigation";
import { ApprovalForms, CancelForm, RescheduleForm } from "@/components/admin/classes/change-forms";
import { ClassForm } from "@/components/admin/classes/class-form";
import { DeleteButton } from "@/components/admin/delete-button";
import { ApprovalChip, ClassStatus } from "@/components/features/classes/class-status";
import { ButtonLink } from "@/components/ui/button";
import { classFormOptions, getClassAdmin, PLATFORM_LABELS } from "@/lib/admin/classes/classes";
import { requireRole } from "@/lib/auth/session";
import { seriesInfo } from "@/lib/classes/series";
import { formatDateTime } from "@/lib/format";
import { deleteClassAction } from "../actions";

export const instant = false;

export default async function ClassPage({ params }: PageProps<"/admin/classes/[id]">) {
  const { id } = await params;
  await requireRole(["admin"], `/admin/classes/${id}`);
  const c = await getClassAdmin(id);
  if (!c) notFound();
  const [options, series] = await Promise.all([classFormOptions(), seriesInfo(id)]);
  const cancelled = c.displayStatus === "cancelled";
  const over = c.displayStatus === "completed";
  return (
    <>
      <nav aria-label="Breadcrumb" className="text-sm text-slate-600">
        <Link href="/admin/classes" className="font-semibold text-navy-800 underline-offset-4 hover:underline">Live classes</Link> / {c.title}
      </nav>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-extrabold">{c.title}</h1>
        {c.approval === "approved" || cancelled ? <ClassStatus status={c.displayStatus} /> : <ApprovalChip approval={c.approval} />}
      </div>
      {c.requestedBy && <p className="mt-1 text-sm text-slate-600">Scheduled by {c.requestedBy} (teacher)</p>}
      <p className="mt-2 text-slate-700">
        {formatDateTime(c.startAt)} · {c.durationMin} min · {PLATFORM_LABELS[c.platform]}
        {c.previousStartAt.length > 0 && <span className="block text-sm text-slate-600">Originally {c.previousStartAt.map((d) => formatDateTime(d)).join(", then ")}</span>}
        {series && <span className="block text-sm text-slate-600">Repeats: {series.summary}</span>}
        {cancelled && c.cancelReason && <span className="block text-sm text-red-800">Cancelled: {c.cancelReason}</span>}
        {c.approval === "declined" && <span className="block text-sm text-red-800">Declined{c.declineReason ? `: ${c.declineReason}` : "."} Students never saw it.</span>}
      </p>
      {c.approval === "pending" && !cancelled && (
        <section aria-labelledby="approval" className="mt-8 max-w-3xl">
          <h2 id="approval" className="text-xl font-bold">Waiting for your approval</h2>
          <p className="mb-3 mt-1 text-sm text-slate-600">Students can&rsquo;t see this class until you approve it.</p>
          <ApprovalForms id={c.id} teacher={c.requestedBy ?? "The teacher"} series={series} />
        </section>
      )}
      {!cancelled && (
        <p className="mt-2 text-sm">
          <a href={c.meetingUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-semibold text-navy-800 underline underline-offset-4 [overflow-wrap:anywhere]">
            Open meeting link (admin)
          </a>
        </p>
      )}

      {!cancelled && (c.displayStatus === "live" || over) && (
        <section aria-labelledby="attendance" className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-5 ring-1 ring-navy-100">
          <div>
            <h2 id="attendance" className="text-xl font-bold">Attendance</h2>
            <p className="mt-1 text-sm text-slate-600">
              {c.attendanceTakenAt ? `Saved ${formatDateTime(c.attendanceTakenAt)}.` : "Not taken yet. The sheet starts from who clicked Join."}
            </p>
          </div>
          <ButtonLink href={`/admin/classes/${c.id}/attendance`} variant={c.attendanceTakenAt ? "outline" : "secondary"}>
            {c.attendanceTakenAt ? "View attendance" : "Take attendance"}
          </ButtonLink>
        </section>
      )}

      {cancelled ? (
        <div className="mt-8">
          <p className="text-sm text-slate-600">Cancelled classes stay listed so students can see what happened. You can delete it once it&rsquo;s no longer useful.</p>
          <div className="mt-3"><DeleteButton action={deleteClassAction} id={c.id} confirmText={`Delete "${c.title}" for good?`} /></div>
        </div>
      ) : (
        <>
          <section aria-labelledby="details" className="mt-8">
            <h2 id="details" className="mb-3 text-xl font-bold">Details</h2>
            <ClassForm initial={c} options={options} series={series} />
          </section>
          {!over && (
            <div className="mt-10 grid max-w-3xl gap-8">
              <section aria-labelledby="reschedule">
                <h2 id="reschedule" className="text-xl font-bold">Reschedule</h2>
                <p className="mb-3 mt-1 text-sm text-slate-600">Students in its batches get a dashboard notice and an email.</p>
                <RescheduleForm id={c.id} startInput={c.startInput} durationMin={c.durationMin} series={series} />
              </section>
              <section aria-labelledby="cancel">
                <h2 id="cancel" className="text-xl font-bold">Cancel</h2>
                <p className="mb-3 mt-1 text-sm text-slate-600">Students in its batches get a dashboard notice and an email. This can&rsquo;t be undone.</p>
                <CancelForm id={c.id} title={c.title} series={series} />
              </section>
            </div>
          )}
        </>
      )}
    </>
  );
}
