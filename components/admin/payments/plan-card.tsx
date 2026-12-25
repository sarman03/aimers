"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { changeScheduleAction, closePlanAction, recordInstalmentAction } from "@/app/admin/payments/actions";
import { DateField, NumberField, SelectField, TextField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { InstalmentFields } from "@/components/admin/payments/instalment-fields";
import { ActionButton } from "@/components/admin/students/action-button";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { PlanSchedule } from "@/components/features/payments/plan-schedule";
import { formatINR } from "@/lib/format";
import type { PlanView } from "@/lib/payments/instalments";
import { MAX_INSTALMENTS } from "@/lib/payments/plan-limits";
import { METHODS } from "./offline-payment-form";

function PayForm({ p, today }: { p: PlanView; today: string }) {
  const { state, pending, fe, formProps } = useAdminAction(recordInstalmentAction);
  return (
    <form {...formProps} className="grid gap-4 pt-4 sm:grid-cols-2">
      <div className="sm:col-span-2"><FormAlert state={state} /></div>
      <input type="hidden" name="planId" value={p.id} />
      <NumberField key={p.paid} name="amount" label="Amount received (₹)" min={1} max={p.balance / 100} defaultValue={p.next ? p.next.left / 100 : undefined} required error={fe.amount} />
      <SelectField name="method" label="Paid by" options={METHODS} defaultValue="upi_offline" required error={fe.method} />
      <DateField name="paidOn" label="Paid on" defaultValue={today} required error={fe.paidOn} />
      <TextField name="reference" label="Reference (optional)" error={fe.reference} hint="UTR, UPI transaction ID or cash receipt number." />
      <div className="sm:col-span-2"><SubmitButton pending={pending}>Record instalment</SubmitButton></div>
    </form>
  );
}

function ScheduleForm({ p, room }: { p: PlanView; room: number }) {
  const { state, pending, fe, formProps } = useAdminAction(changeScheduleAction);
  const parts = p.parts.filter((x) => x.left > 0).map((x) => ({ amount: x.left / 100, date: indiaDate(x.dueOn) }));
  return (
    <form {...formProps} className="grid gap-4 pt-4">
      <FormAlert state={state} />
      <input type="hidden" name="planId" value={p.id} />
      <InstalmentFields key={`${p.paid}-${p.total}-${p.parts.map((x) => x.dueOn).join()}`} paid={p.paid / 100} max={room} initial={{ total: p.total / 100, parts }} errors={fe} />
      <div><SubmitButton pending={pending}>Save schedule</SubmitButton></div>
    </form>
  );
}

const indiaDate = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(iso));
const summary = "flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-navy-900";
const arrow = <ChevronDown aria-hidden className="h-5 w-5 shrink-0 text-gold-700 transition group-open:rotate-180" />;

/** One student's instalment plan: where it stands, and what an admin can do about it. */
export function AdminPlanCard({ p, today }: { p: PlanView; today: string }) {
  const open = p.status === "active" && p.balance > 0;
  // The forms stay mounted (hidden) after the last instalment, or their "saved" message would disappear with them.
  const [wasOpen] = useState(open);
  return (
    <article aria-label={`Instalments for ${p.courses}`} className="rounded-2xl border border-navy-100 bg-white p-5">
      <PlanSchedule p={p} headingLevel={3} />
      {wasOpen && (
        <div hidden={!open} className="mt-4 divide-y divide-navy-100 border-t border-navy-100">
          <details className="group py-2"><summary className={summary}><span>Record an instalment</span>{arrow}</summary><PayForm p={p} today={today} /></details>
          <details className="group py-2">
            <summary className={summary}><span>Change amounts or due dates</span>{arrow}</summary>
            <ScheduleForm p={p} room={Math.max(1, MAX_INSTALMENTS - p.paidCount)} />
          </details>
          <div className="pt-4">
            <ActionButton
              action={closePlanAction}
              fields={{ planId: p.id }}
              confirmText={`Stop expecting the remaining ${formatINR(p.balance / 100)}? The student keeps access until the exam, and gets no more reminders.`}
            >
              Close plan
            </ActionButton>
          </div>
        </div>
      )}
    </article>
  );
}
