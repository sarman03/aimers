"use client";

import { updateEnrolmentAction } from "@/app/admin/students/actions";
import { DateField, SelectField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { EnrolmentStatus } from "@/components/features/payments/enrolment-status";
import { isLifetime } from "@/lib/access-end";
import { formatDate } from "@/lib/format";
import type { AdminEnrolment } from "@/lib/admin/students/students";
import { ActionButton } from "./action-button";

type Row = AdminEnrolment & { validUntilDay: string };

const SOURCE_LABELS: Record<string, string> = { online: "Online payment", offline: "Offline payment", admin_grant: "Granted by admin", free: "Free course" };

function ExtendForm({ e, today }: { e: Row; today: string }) {
  const { state, pending, fe, formProps } = useAdminAction(updateEnrolmentAction);
  return (
    <form {...formProps} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="id" value={e.id} />
      <input type="hidden" name="op" value="extend" />
      <DateField name="validUntil" label="Access until" defaultValue={isLifetime(e.validUntil) || e.followsExam ? "" : e.validUntilDay > today ? e.validUntilDay : today} error={fe.validUntil} hint={e.isSeries ? "Leave blank for lifetime access." : `Leave blank for access until the exam${e.examDate ? ` (${formatDate(e.examDate)})` : ""}.`} />
      <SubmitButton pending={pending} size="md">Save date</SubmitButton>
      <div className="basis-full"><FormAlert state={state} /></div>
    </form>
  );
}

function MoveForm({ e, batches }: { e: AdminEnrolment; batches: { value: string; label: string }[] }) {
  const { state, pending, fe, formProps } = useAdminAction(updateEnrolmentAction);
  const others = batches.filter((b) => b.value !== e.batchId);
  if (others.length === 0) return null;
  return (
    <form {...formProps} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="id" value={e.id} />
      <input type="hidden" name="op" value="move" />
      <SelectField name="batchId" label="Move to batch" options={others} required placeholder="Choose a batch" error={fe.batchId} />
      <SubmitButton pending={pending} size="md">Move</SubmitButton>
      <div className="basis-full"><FormAlert state={state} /></div>
    </form>
  );
}

export function EnrolmentCard({ e, batches, today }: { e: Row; batches: { value: string; label: string }[]; today: string }) {
  const titleId = `enrol-${e.id}`;
  return (
    <article aria-labelledby={titleId} className="rounded-2xl border border-navy-100 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 id={titleId} className="text-base font-bold text-navy-900">{e.course} <span className="font-normal text-slate-600">· {e.batch}</span></h3>
          <p className="mt-1 text-sm text-slate-600">
            {SOURCE_LABELS[e.source] ?? e.source} · from {formatDate(e.validFrom)} {isLifetime(e.validUntil) ? "· Lifetime access" : `until ${formatDate(e.validUntil)}${e.followsExam ? " (exam date)" : ""}`}
          </p>
        </div>
        <EnrolmentStatus state={e.state} daysLeft={e.daysLeft} />
      </div>
      {e.status === "refunded" && (
        <p className="mt-4 border-t border-navy-100 pt-4 text-sm text-slate-700">
          Marked as refunded, so access is removed. Send the money back from your bank or payment app if you haven&rsquo;t already. To give access again, use &ldquo;Give free access&rdquo; or record a new payment.
        </p>
      )}
      {e.status !== "refunded" && (
        <div className="mt-4 grid gap-4 border-t border-navy-100 pt-4 lg:grid-cols-2">
          <ExtendForm e={e} today={today} />
          <MoveForm e={e} batches={batches} />
          <div className="flex flex-wrap gap-2 lg:col-span-2">
            {e.status === "paused" ? (
              <p className="basis-full text-sm font-semibold text-amber-900">Paused because an instalment is late. Record the payment or change its due date under Instalments below, and access opens again.</p>
            ) : null}
            {e.status === "suspended" ? (
              <ActionButton action={updateEnrolmentAction} fields={{ id: e.id, op: "reactivate" }}>Reactivate</ActionButton>
            ) : (
              <ActionButton action={updateEnrolmentAction} fields={{ id: e.id, op: "suspend" }} confirmText={`Suspend ${e.course}? The student loses access until you reactivate it.`}>
                Suspend
              </ActionButton>
            )}
            <ActionButton
              action={updateEnrolmentAction}
              fields={{ id: e.id, op: "refund" }}
              tone="danger"
              confirmText={`Mark ${e.course} as refunded? Access is removed for good${e.hasPlan ? ", along with every other course paid for in the same instalments, and all its instalments are marked refunded" : e.hasPayment ? ", along with any other course the same payment unlocked, and the payment is marked refunded" : ""}. Send the money back separately.`}
            >
              Mark refunded
            </ActionButton>
          </div>
        </div>
      )}
    </article>
  );
}
