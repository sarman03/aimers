"use client";

import { removeBatch, saveBatch } from "@/app/admin/courses/actions";
import { DeleteButton } from "@/components/admin/delete-button";
import { CheckboxField, DateField, NumberField, TextField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { StatusPill } from "@/components/admin/table";
import type { BatchRow } from "@/lib/admin/catalog/batches";
import { formatDate } from "@/lib/format";

function BatchForm({ courseId, batch }: { courseId: string; batch?: BatchRow }) {
  const { state, pending, fe, formProps } = useAdminAction(saveBatch, { resetOnSuccess: !batch });
  return (
    <form {...formProps} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <div className="sm:col-span-2 lg:col-span-3"><FormAlert state={state} /></div>
      <input type="hidden" name="courseId" value={courseId} />
      {batch && <input type="hidden" name="id" value={batch.id} />}
      <TextField name="name" label="Batch name" defaultValue={batch?.name} required error={fe.name} />
      <DateField name="startDate" label="Start date" defaultValue={batch?.startDate} required error={fe.startDate} />
      <DateField name="endDate" label="End date (optional)" defaultValue={batch?.endDate} error={fe.endDate} />
      <DateField name="examDate" label="Exam date" defaultValue={batch?.examDate} required error={fe.examDate} hint="Students keep access until the end of this day. If the batch prepares for two exams, use the later one. You can change it later." />
      <NumberField name="capacity" label="Seats (optional)" defaultValue={batch?.capacity} min={1} error={fe.capacity} />
      <CheckboxField name="isOpenForEnrolment" label="Open for enrolment" defaultChecked={batch?.isOpenForEnrolment ?? true} />
      <div className="flex items-center sm:col-span-2 lg:col-span-3 lg:justify-end">
        <SubmitButton pending={pending} size="sm">{batch ? "Save batch" : "Add batch"}</SubmitButton>
      </div>
    </form>
  );
}

export function BatchManager({ courseId, batches }: { courseId: string; batches: BatchRow[] }) {
  return (
    <section aria-labelledby="batches-heading" className="mt-10">
      <h2 id="batches-heading" className="text-xl font-bold">Batches</h2>
      <p className="mt-1 text-sm text-slate-600">Open batches are shown on the course page. Closed batches stay hidden.</p>
      <ul className="mt-4 space-y-3">
        {batches.map((b) => (
          <li key={b.id} className="rounded-2xl border border-navy-100 bg-white">
            <details>
              <summary className="flex min-h-14 cursor-pointer flex-wrap items-center gap-3 px-4 py-3">
                <span className="font-semibold">{b.name}</span>
                <span className="text-sm text-slate-600">from {formatDate(b.startDate)}{b.endDate ? ` to ${formatDate(b.endDate)}` : ""}{b.examDate ? ` · exam ${formatDate(b.examDate)}` : ""}</span>
                {!b.examDate && <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">Add the exam date</span>}
                <StatusPill on={b.isOpenForEnrolment} onLabel="Open" offLabel="Closed" />
              </summary>
              <div className="border-t border-navy-50 p-4">
                <BatchForm courseId={courseId} batch={b} />
                <div className="mt-3"><DeleteButton action={removeBatch} id={b.id} label="Delete batch" confirmText={`Delete batch "${b.name}"?`} /></div>
              </div>
            </details>
          </li>
        ))}
      </ul>
      <div className="mt-4 rounded-2xl border border-dashed border-navy-200 bg-white p-4">
        <h3 className="mb-3 text-sm font-semibold">Add a batch</h3>
        <BatchForm courseId={courseId} />
      </div>
    </section>
  );
}
