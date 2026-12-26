"use client";

import { useState } from "react";
import { CheckboxGroup, DateField, SelectField, TextArea, TextField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import type { AdminFormState } from "@/lib/admin/form-data";
import { ALL_SUBJECTS, PLAN_LABELS, type PlanKind } from "@/lib/plan/labels";
import type { Option, PlanRow } from "@/lib/plan/plan";
import { cn } from "@/lib/utils";

const KINDS = Object.entries(PLAN_LABELS) as [PlanKind, string][];

export function PlanForm({ action, initial, subjects, courses, series, allSubjects }: {
  action: (prev: AdminFormState, fd: FormData) => Promise<AdminFormState>;
  initial?: PlanRow;
  subjects: Option[]; courses: Option[]; series: Option[];
  /** Admins can plan a test over several subjects. */
  allSubjects: boolean;
}) {
  const { state, pending, fe, formProps } = useAdminAction(action);
  const [kind, setKind] = useState<PlanKind>(initial?.kind ?? "classes");
  const chosen = initial?.batches.map((b) => b.id);
  const test = kind === "test";
  const made = Boolean(initial?.test);
  return (
    <form {...formProps} className="grid max-w-3xl gap-5 rounded-2xl border border-navy-100 bg-white p-5 sm:p-6">
      <FormAlert state={state} />
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <fieldset>
        <legend className="text-sm font-semibold text-navy-900">What is it?</legend>
        <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {KINDS.map(([value, label]) => (
            <label key={value} className={cn("flex min-h-11 items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold text-navy-900", value === kind ? "border-navy-900 bg-navy-50" : "border-navy-200 bg-white", made && value !== "test" && "opacity-60")}>
              <input type="radio" name="kind" value={value} checked={value === kind} disabled={made && value !== "test"} onChange={() => setKind(value)} className="h-4 w-4 accent-navy-900" /> {label}
            </label>
          ))}
        </div>
        {fe.kind && <p className="mt-1 text-sm text-red-700">{fe.kind}</p>}
      </fieldset>
      <div className="grid gap-5 sm:grid-cols-2">
        <SelectField
          name="subjectId" label="Subject" options={subjects} defaultValue={initial?.subjectId} error={fe.subjectId}
          required={!(test && allSubjects)} clearable={test && allSubjects} placeholder={test && allSubjects ? ALL_SUBJECTS : undefined}
        />
        <TextField name="unit" label="Chapter or chapters" defaultValue={initial?.unit} error={fe.unit} placeholder="Plant Kingdom & Animal Kingdom" hint="Use the same words for a chapter's classes, PYQs and test. Students see them together." />
      </div>
      <TextField name="title" label="Title" defaultValue={initial?.title} required error={fe.title} placeholder={test ? "Biology test 2" : "Plant Kingdom"} />
      <div className="grid gap-5 sm:grid-cols-2">
        <DateField name="fromDay" label="First day" defaultValue={initial?.fromDay} required error={fe.fromDay} />
        <DateField name="toDay" label="Last day" defaultValue={initial && initial.toDay !== initial.fromDay ? initial.toDay : ""} error={fe.toDay} hint="Leave blank for one day." />
      </div>
      <TextArea name="syllabus" label={test ? "What the test covers" : "Notes for students"} defaultValue={initial?.syllabus} rows={3} error={fe.syllabus} hint="Optional." />
      {test ? (
        <div className="grid gap-3">
          <CheckboxGroup name="batches" legend="For which test series?" options={series} defaultValues={chosen} error={fe.batches} />
          <p className="text-sm text-slate-600">Students of courses that include a series get its tests too.</p>
          {courses.length > 0 && (
            <details open={initial?.area === "course" && initial.batches.length > 0}>
              <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-navy-900">Or only for a course batch, as a chapter test</summary>
              <CheckboxGroup name="batches" legend="Batches" options={courses} defaultValues={chosen} />
            </details>
          )}
        </div>
      ) : (
        <CheckboxGroup name="batches" legend="For which batches?" options={courses} defaultValues={chosen} error={fe.batches} />
      )}
      <div><SubmitButton pending={pending}>{initial ? "Save changes" : "Add to the plan"}</SubmitButton></div>
    </form>
  );
}
