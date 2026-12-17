import Link from "next/link";
import { notFound } from "next/navigation";
import { CancelForm, RescheduleForm } from "@/components/admin/classes/change-forms";
import { ClassForm } from "@/components/admin/classes/class-form";
import { DeleteButton } from "@/components/admin/delete-button";
import { Flash } from "@/components/admin/flash";
import { ClassStatus } from "@/components/features/classes/class-status";
import { ButtonLink } from "@/components/ui/button";
import { classFormOptions, getClassAdmin, PLATFORM_LABELS } from "@/lib/admin/classes/classes";
import { requireRole } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/format";
import { deleteClassAction } from "../actions";

export const instant = false;

export default async function ClassPage({ params, searchParams }: PageProps<"/admin/classes/[id]">) {
  const { id } = await params;
  await requireRole(["admin"], `/admin/classes/${id}`);
  const c = await getClassAdmin(id);
  if (!c) notFound();
  const options = await classFormOptions();
  const cancelled = c.displayStatus === "cancelled";
  const over = c.displayStatus === "completed";
  return (
    <>
      <Flash searchParams={searchParams} />
      <nav aria-label="Breadcrumb" className="text-sm text-slate-600">
        <Link href="/admin/classes" className="font-semibold text-navy-800 underline-offset-4 hover:underline">Live classes</Link> / {c.title}
      </nav>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-extrabold">{c.title}</h1>
        <ClassStatus status={c.displayStatus} />
      </div>
      <p className="mt-2 text-slate-700">
        {formatDateTime(c.startAt)} · {c.durationMin} min · {PLATFORM_LABELS[c.platform]}
        {c.previousStartAt.length > 0 && <span className="block text-sm text-slate-600">Originally {c.previousStartAt.map((d) => formatDateTime(d)).join(", then ")}</span>}
        {cancelled && c.cancelReason && <span className="block text-sm text-red-800">Cancelled: {c.cancelReason}</span>}
      </p>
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
            <ClassForm initial={c} options={options} />
          </section>
          {!over && (
            <div className="mt-10 grid max-w-3xl gap-8">
              <section aria-labelledby="reschedule">
                <h2 id="reschedule" className="text-xl font-bold">Reschedule</h2>
                <p className="mb-3 mt-1 text-sm text-slate-600">Students in its batches get a dashboard notice and an email.</p>
                <RescheduleForm id={c.id} startInput={c.startInput} durationMin={c.durationMin} />
              </section>
              <section aria-labelledby="cancel">
                <h2 id="cancel" className="text-xl font-bold">Cancel</h2>
                <p className="mb-3 mt-1 text-sm text-slate-600">Students in its batches get a dashboard notice and an email. This can&rsquo;t be undone.</p>
                <CancelForm id={c.id} title={c.title} />
              </section>
            </div>
          )}
        </>
      )}
    </>
  );
}
