"use client";

import { approveClassAction, cancelClassAction, declineClassAction, rescheduleClassAction } from "@/app/admin/classes/actions";
import { CheckboxField, DateTimeField, NumberField, TextField } from "@/components/admin/fields";
import type { AdminFormState } from "@/lib/admin/form-data";

type Action = (prev: AdminFormState, fd: FormData) => Promise<AdminFormState>;
import { FormAlert } from "@/components/admin/form-alert";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { Button } from "@/components/ui/button";

/** Admins get "Schedule anyway" for a deliberate clash; teachers use their own action and can't keep a clash. */
export function RescheduleForm({ id, startInput, durationMin, action = rescheduleClassAction, admin = true, tellStudents = true }: {
  id: string; startInput: string; durationMin: number; action?: Action; admin?: boolean;
  /** False while the class waits for approval: students never saw it. */
  tellStudents?: boolean;
}) {
  const { state, pending, fe, formProps } = useAdminAction(action);
  return (
    <form {...formProps} className="grid gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:grid-cols-2">
      <div className="sm:col-span-2"><FormAlert state={state} /></div>
      <input type="hidden" name="id" value={id} />
      <DateTimeField name="startAt" label="New start time" defaultValue={startInput} required error={fe.startAt} hint="India time." />
      <NumberField name="durationMin" label="Duration (minutes)" defaultValue={durationMin} min={15} max={60} required error={fe.durationMin} />
      {tellStudents && <TextField className="sm:col-span-2" name="reason" label="Reason (optional, shown to students)" error={fe.reason} />}
      {admin && <div className="sm:col-span-2"><CheckboxField name="allowClash" label="Schedule anyway, even if it overlaps another class" /></div>}
      <div className="sm:col-span-2">
        <Button type="submit" disabled={pending} aria-disabled={pending}>{pending ? "Saving…" : tellStudents ? "Reschedule and tell students" : "Change the time"}</Button>
      </div>
    </form>
  );
}

export function CancelForm({ id, title, action = cancelClassAction, tellStudents = true }: { id: string; title: string; action?: Action; tellStudents?: boolean }) {
  const { state, pending, fe, formProps } = useAdminAction(action, {
    confirm: tellStudents
      ? { title: `Cancel "${title}"?`, body: "Students in its batches are emailed and see a notice.", confirmLabel: "Cancel class", cancelLabel: "Keep the class", tone: "danger" }
      : { title: `Withdraw "${title}"?`, body: "The admin won't see this request any more.", confirmLabel: "Withdraw", cancelLabel: "Keep it", tone: "danger" },
  });
  return (
    <form
      {...formProps}
      className="grid gap-4 rounded-2xl border border-red-100 bg-white p-5"
    >
      <FormAlert state={state} />
      <input type="hidden" name="id" value={id} />
      {tellStudents && <TextField name="reason" label="Reason (optional, shown to students)" error={fe.reason} />}
      <div>
        <button type="submit" disabled={pending} className="inline-flex min-h-11 items-center rounded-lg border border-red-200 px-4 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60">
          {pending ? "Cancelling…" : tellStudents ? "Cancel class" : "Withdraw request"}
        </button>
      </div>
    </form>
  );
}

/** A teacher's class request: approve it (students see it from then on) or decline it with a reason for the teacher. */
export function ApprovalForms({ id, teacher }: { id: string; teacher: string }) {
  const approve = useAdminAction(approveClassAction);
  const decline = useAdminAction(declineClassAction);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <form {...approve.formProps} className="grid content-start gap-3 rounded-2xl border border-emerald-200 bg-white p-5">
        <FormAlert state={approve.state} />
        <input type="hidden" name="id" value={id} />
        <p className="text-sm text-slate-700">Students in its batches see it at once and get the usual reminder. {teacher} is emailed.</p>
        <CheckboxField name="allowClash" label="Approve anyway, even if it overlaps another class" />
        <div><Button type="submit" disabled={approve.pending}>{approve.pending ? "Approving…" : "Approve class"}</Button></div>
      </form>
      <form {...decline.formProps} className="grid content-start gap-3 rounded-2xl border border-red-100 bg-white p-5">
        <FormAlert state={decline.state} />
        <input type="hidden" name="id" value={id} />
        <TextField name="reason" label={`Reason (optional, emailed to ${teacher})`} error={decline.fe.reason} />
        <div>
          <button type="submit" disabled={decline.pending} className="inline-flex min-h-11 items-center rounded-lg border border-red-200 px-4 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60">
            {decline.pending ? "Declining…" : "Decline"}
          </button>
        </div>
      </form>
    </div>
  );
}
