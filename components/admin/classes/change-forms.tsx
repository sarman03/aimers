"use client";

import { approveClassAction, cancelClassAction, declineClassAction, rescheduleClassAction } from "@/app/admin/classes/actions";
import { CheckboxField, DateTimeField, NumberField, TextField } from "@/components/admin/fields";
import type { AdminFormState } from "@/lib/admin/form-data";
import type { SeriesInfo } from "@/lib/classes/series";
import { ScopeField } from "./scope-field";
import { ClashList } from "./when-fields";

type Action = (prev: AdminFormState, fd: FormData) => Promise<AdminFormState>;
import { FormAlert } from "@/components/admin/form-alert";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { Button } from "@/components/ui/button";

/** Set by the calendar's side panel: the calendar address to go back to once the change is saved. */
function ReturnTo({ to }: { to?: string }) {
  return to ? <input type="hidden" name="returnTo" value={to} /> : null;
}

/** Admins get "Schedule anyway" for a deliberate clash; teachers use their own action and can't keep a clash. */
export function RescheduleForm({ id, startInput, durationMin, action = rescheduleClassAction, admin = true, tellStudents = true, returnTo, series }: {
  id: string; startInput: string; durationMin: number; action?: Action; admin?: boolean;
  /** False while the class waits for approval: students never saw it. */
  tellStudents?: boolean;
  returnTo?: string;
  series?: SeriesInfo | null;
}) {
  const { state, pending, fe, formProps } = useAdminAction(action);
  const wide = returnTo ? "" : "sm:col-span-2";
  return (
    <form {...formProps} className={returnTo ? "grid gap-4" : "grid gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:grid-cols-2"}>
      <ReturnTo to={returnTo} />
      <div className={wide}><FormAlert state={state} /><ClashList state={state} /></div>
      <input type="hidden" name="id" value={id} />
      <DateTimeField name="startAt" label="New start time" defaultValue={startInput} required error={fe.startAt} hint="India time." />
      <NumberField name="durationMin" label="Duration (minutes)" defaultValue={durationMin} min={15} max={60} required error={fe.durationMin} />
      <ScopeField className={wide} series={series} note="Later classes move by the same number of days, to the same new time." />
      {tellStudents && <TextField className={wide} name="reason" label="Reason (optional, shown to students)" error={fe.reason} />}
      {admin && <div className={wide}><CheckboxField name="allowClash" label="Schedule anyway, even if it overlaps another class" /></div>}
      <div className={wide}>
        <Button type="submit" disabled={pending} aria-disabled={pending}>{pending ? "Saving…" : tellStudents ? "Reschedule and tell students" : "Change the time"}</Button>
      </div>
    </form>
  );
}

export function CancelForm({ id, title, action = cancelClassAction, tellStudents = true, returnTo, series }: { id: string; title: string; action?: Action; tellStudents?: boolean; returnTo?: string; series?: SeriesInfo | null }) {
  const { state, pending, fe, formProps } = useAdminAction(action, {
    confirm: (button) => {
      const many = new FormData(button?.closest("form") ?? undefined).get("scope") === "later" ? (series?.later ?? 0) + 1 : 0;
      return tellStudents
        ? { title: many ? `Cancel ${many} classes of "${title}"?` : `Cancel "${title}"?`, body: "Students in its batches are emailed and see a notice.", confirmLabel: many ? `Cancel ${many} classes` : "Cancel class", cancelLabel: many ? "Keep the classes" : "Keep the class", tone: "danger" }
        : { title: many ? `Withdraw ${many} classes of "${title}"?` : `Withdraw "${title}"?`, body: "The admin won't see this request any more.", confirmLabel: "Withdraw", cancelLabel: "Keep it", tone: "danger" };
    },
  });
  return (
    <form
      {...formProps}
      className={returnTo ? "grid gap-4" : "grid gap-4 rounded-2xl border border-red-100 bg-white p-5"}
    >
      <ReturnTo to={returnTo} />
      <FormAlert state={state} />
      <input type="hidden" name="id" value={id} />
      <ScopeField series={series} />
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
export function ApprovalForms({ id, teacher, returnTo, series }: { id: string; teacher: string; returnTo?: string; series?: SeriesInfo | null }) {
  const approve = useAdminAction(approveClassAction);
  const decline = useAdminAction(declineClassAction);
  const set = series ? "the whole set" : "";
  return (
    <div className={returnTo ? "grid gap-4" : "grid gap-4 sm:grid-cols-2"}>
      <form {...approve.formProps} className="grid content-start gap-3 rounded-2xl border border-emerald-200 bg-white p-5">
        <ReturnTo to={returnTo} />
        <FormAlert state={approve.state} />
        <ClashList state={approve.state} />
        <input type="hidden" name="id" value={id} />
        {series && <p className="text-sm font-semibold text-navy-900">{series.summary}</p>}
        <p className="text-sm text-slate-700">Students in its batches see {series ? "them" : "it"} at once and get the usual reminder{series ? "s" : ""}. {teacher} is emailed.</p>
        <CheckboxField name="allowClash" label="Approve anyway, even if it overlaps another class" />
        <div><Button type="submit" disabled={approve.pending}>{approve.pending ? "Approving…" : set ? `Approve ${set}` : "Approve class"}</Button></div>
      </form>
      <form {...decline.formProps} className="grid content-start gap-3 rounded-2xl border border-red-100 bg-white p-5">
        <ReturnTo to={returnTo} />
        <FormAlert state={decline.state} />
        <input type="hidden" name="id" value={id} />
        <TextField name="reason" label={`Reason (optional, emailed to ${teacher})`} error={decline.fe.reason} />
        <div>
          <button type="submit" disabled={decline.pending} className="inline-flex min-h-11 items-center rounded-lg border border-red-200 px-4 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60">
            {decline.pending ? "Declining…" : set ? `Decline ${set}` : "Decline"}
          </button>
        </div>
      </form>
    </div>
  );
}
