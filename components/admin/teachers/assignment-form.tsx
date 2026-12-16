"use client";

import { useState } from "react";
import { saveAssignmentAction } from "@/app/admin/teachers/actions";
import { CheckboxGroup, SelectField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";

type Option = { value: string; label: string; subjects: { value: string; label: string }[] };

export function AssignmentForm({ teacherId, options }: { teacherId: string; options: Option[] }) {
  const { state, pending, fe, formProps } = useAdminAction(saveAssignmentAction, { resetOnSuccess: true });
  const [chosen, setChosen] = useState({ batchId: "", at: 0 });
  // The form resets after a successful save, so a batch chosen before that save no longer counts.
  const batchId = state.ok && (state.at ?? 0) > chosen.at ? "" : chosen.batchId;
  const subjects = options.find((o) => o.value === batchId)?.subjects ?? [];
  return (
    <form
      {...formProps}
      className="grid gap-4 rounded-2xl border border-navy-100 bg-white p-5"
    >
      <FormAlert state={state} />
      <input type="hidden" name="teacherId" value={teacherId} />
      <div onChange={(e) => { const t = e.target; if (t instanceof HTMLSelectElement && t.name === "batchId") setChosen({ batchId: t.value, at: Date.now() }); }}>
        <SelectField name="batchId" label="Batch" options={options} required placeholder="Choose a batch" error={fe.batchId} />
      </div>
      {batchId ? (
        <CheckboxGroup key={batchId} name="subjects" legend="Subjects they teach in this batch" options={subjects} error={fe.subjects} />
      ) : (
        <p className="text-sm text-slate-600">Choose a batch to see its subjects.</p>
      )}
      <div><SubmitButton pending={pending}>Save assignment</SubmitButton></div>
    </form>
  );
}
