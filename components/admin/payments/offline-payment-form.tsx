"use client";

import { recordOfflinePaymentAction } from "@/app/admin/payments/actions";
import { DateField, NumberField, SelectField, TextArea, TextField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";

const METHODS = [
  { value: "bank_transfer", label: "Bank transfer" },
  { value: "upi_offline", label: "UPI (offline)" },
  { value: "cash", label: "Cash" },
  { value: "other", label: "Other" },
];

export function OfflinePaymentForm({ batches, today, defaultEmail }: { batches: { value: string; label: string }[]; today: string; defaultEmail?: string }) {
  const { state, pending, fe, formProps } = useAdminAction(recordOfflinePaymentAction);
  return (
    <form {...formProps} className="grid max-w-3xl gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:grid-cols-2 sm:p-6">
      <div className="sm:col-span-2"><FormAlert state={state} /></div>
      <TextField type="email" name="studentEmail" label="Student email" defaultValue={defaultEmail} required error={fe.studentEmail} />
      <TextField name="studentName" label="Student name (new students only)" error={fe.studentName} hint="Only needed if no account uses this email yet. We create one they can log in with." />
      <div className="sm:col-span-2">
        <SelectField name="batchId" label="Course and batch" options={batches} required placeholder="Choose a batch" error={fe.batchId} />
      </div>
      <NumberField name="amount" label="Amount received (₹)" min={1} max={1000000} required error={fe.amount} />
      <SelectField name="method" label="Paid by" options={METHODS} required placeholder="Choose a method" error={fe.method} />
      <DateField name="paidOn" label="Paid on" defaultValue={today} required error={fe.paidOn} />
      <TextField name="reference" label="Reference (optional)" error={fe.reference} hint="UTR, UPI transaction ID or cash receipt number." />
      <TextArea className="sm:col-span-2" name="note" label="Internal note (optional)" rows={2} error={fe.note} />
      <p className="text-sm text-slate-600 sm:col-span-2">Saving marks the payment as verified, activates the course for the full validity period and emails the student a confirmation.</p>
      <div className="sm:col-span-2"><SubmitButton pending={pending}>Record payment</SubmitButton></div>
    </form>
  );
}
