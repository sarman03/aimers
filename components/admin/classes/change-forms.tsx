"use client";

import { cancelClassAction, rescheduleClassAction } from "@/app/admin/classes/actions";
import { DateTimeField, NumberField, TextField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { Button } from "@/components/ui/button";

export function RescheduleForm({ id, startInput, durationMin }: { id: string; startInput: string; durationMin: number }) {
  const { state, pending, fe, formProps } = useAdminAction(rescheduleClassAction);
  return (
    <form {...formProps} className="grid gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:grid-cols-2">
      <div className="sm:col-span-2"><FormAlert state={state} /></div>
      <input type="hidden" name="id" value={id} />
      <DateTimeField name="startAt" label="New start time" defaultValue={startInput} required error={fe.startAt} hint="India time." />
      <NumberField name="durationMin" label="Duration (minutes)" defaultValue={durationMin} min={15} max={60} required error={fe.durationMin} />
      <TextField className="sm:col-span-2" name="reason" label="Reason (optional, shown to students)" error={fe.reason} />
      <div className="sm:col-span-2">
        <Button type="submit" disabled={pending} aria-disabled={pending}>{pending ? "Saving…" : "Reschedule and tell students"}</Button>
      </div>
    </form>
  );
}

export function CancelForm({ id, title }: { id: string; title: string }) {
  const { state, pending, fe, formProps } = useAdminAction(cancelClassAction);
  return (
    <form
      {...formProps}
      onSubmit={(e) => {
        if (!window.confirm(`Cancel "${title}"? Students in its batches are emailed and see a notice.`)) return e.preventDefault();
        formProps.onSubmit(e);
      }}
      className="grid gap-4 rounded-2xl border border-red-100 bg-white p-5"
    >
      <FormAlert state={state} />
      <input type="hidden" name="id" value={id} />
      <TextField name="reason" label="Reason (optional, shown to students)" error={fe.reason} />
      <div>
        <button type="submit" disabled={pending} className="inline-flex min-h-11 items-center rounded-lg border border-red-200 px-4 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60">
          {pending ? "Cancelling…" : "Cancel class"}
        </button>
      </div>
    </form>
  );
}
