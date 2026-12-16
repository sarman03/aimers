"use client";

import { grantEnrolmentAction } from "@/app/admin/students/actions";
import { DateField, SelectField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";

export function GrantForm({ studentId, batches }: { studentId: string; batches: { value: string; label: string }[] }) {
  const { state, pending, fe, formProps } = useAdminAction(grantEnrolmentAction, { resetOnSuccess: true });
  return (
    <form {...formProps} className="grid gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:grid-cols-[1fr_12rem_auto] sm:items-end">
      <div className="sm:col-span-3"><FormAlert state={state} /></div>
      <input type="hidden" name="studentId" value={studentId} />
      <SelectField name="batchId" label="Course and batch" options={batches} required placeholder="Choose a batch" error={fe.batchId} />
      <DateField name="validUntil" label="Access until (optional)" error={fe.validUntil} hint="Blank: the course's usual validity." />
      <div className="sm:pb-6"><SubmitButton pending={pending}>Grant access</SubmitButton></div>
    </form>
  );
}
