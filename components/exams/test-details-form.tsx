"use client";

import { CheckboxField, CheckboxGroup, DateTimeField, NumberField, SelectField, TextArea, TextField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import type { AdminFormState } from "@/lib/admin/form-data";
import type { StaffTestDetail } from "@/lib/exams/builder";
import { AREA_TEXT, type TestArea } from "@/lib/exams/area";
import { ANSWER_POLICY_LABELS, TEST_TYPE_LABELS } from "@/lib/exams/labels";
import { PATTERNS, type PatternKey } from "@/lib/exams/patterns";

const TYPES = Object.entries(TEST_TYPE_LABELS).map(([value, label]) => ({ value, label }));
const POLICIES = Object.entries(ANSWER_POLICY_LABELS).map(([value, label]) => ({ value, label }));

export function TestDetailsForm({ action, area, id, initial, pattern, plan, batchOptions, locked }: {
  action: (prev: AdminFormState, fd: FormData) => Promise<AdminFormState>;
  area: TestArea;
  id?: string;
  initial?: StaffTestDetail["form"];
  /** A new test only: the paper to start from. Its sections are added when the test is made. */
  pattern?: PatternKey;
  /** A new test only: the planned test it becomes. */
  plan?: { id: string; title: string; type: string; batches: string[]; day: string; days: string };
  batchOptions: { value: string; label: string }[];
  /** Students have taken the test: duration and shuffling can't change. */
  locked?: boolean;
}) {
  const { state, pending, fe, formProps } = useAdminAction(action);
  const paper = pattern && PATTERNS[pattern];
  return (
    <form {...formProps} className="grid max-w-3xl gap-5 rounded-2xl border border-navy-100 bg-white p-5 sm:p-6">
      <FormAlert state={state} />
      {id && <input type="hidden" name="id" value={id} />}
      <input type="hidden" name="area" value={area} />
      {pattern && <input type="hidden" name="pattern" value={pattern} />}
      {plan && <input type="hidden" name="plan" value={plan.id} />}
      <TextField name="title" label="Title" defaultValue={initial?.title ?? plan?.title} required error={fe.title} placeholder={area === "series" ? "PPMET full-length test 1" : "Cell biology – chapter test"} />
      <div className="grid gap-5 sm:grid-cols-2">
        <SelectField name="type" label="Type" options={TYPES} defaultValue={initial?.type ?? plan?.type ?? (area === "series" ? "mock" : "chapter")} required error={fe.type} />
        <NumberField name="durationMin" label="Duration (minutes)" defaultValue={initial?.durationMin ?? paper?.durationMin ?? 60} min={5} max={300} required error={fe.durationMin} hint={locked ? "Fixed: students have taken this test." : "5 to 300 minutes."} />
        <NumberField name="maxAttempts" label="Attempts allowed" defaultValue={initial?.maxAttempts ?? 1} min={1} max={20} required error={fe.maxAttempts} />
        <NumberField name="passingPercent" label="Pass mark (%)" defaultValue={initial?.passingPercent ?? null} min={0} max={100} error={fe.passingPercent} hint="Optional. Leave blank for no pass or fail." />
      </div>

      <CheckboxGroup name="batches" legend={AREA_TEXT[area].chooseLegend} options={batchOptions} defaultValues={initial?.batches ?? plan?.batches} error={fe.batches} />
      <CheckboxField name="isFree" label="Free test: any signed-in student can take it" defaultChecked={initial?.isFree} />

      <fieldset className="grid gap-5 sm:grid-cols-2">
        <legend className="mb-1 text-sm font-semibold text-navy-900">Window <span className="font-normal text-slate-600">(optional, India time)</span></legend>
        <DateTimeField name="windowStart" label="Opens" defaultValue={initial?.windowStart ?? (plan && `${plan.day}T10:00`)} error={fe.windowStart} hint={plan && `Planned for ${plan.days}. 10:00 am is only a suggestion: set the real time.`} />
        <DateTimeField name="windowEnd" label="Closes" defaultValue={initial?.windowEnd} error={fe.windowEnd} hint="Time left is cut short if a student starts close to this." />
      </fieldset>

      <div className="grid gap-1 sm:grid-cols-2">
        <CheckboxField name="shuffleQuestions" label="Shuffle questions within sections" defaultChecked={initial?.shuffleQuestions ?? true} />
        <CheckboxField name="shuffleOptions" label="Shuffle answer options" defaultChecked={initial?.shuffleOptions ?? false} />
        <div className="sm:col-span-2">
          <CheckboxField name="skipOption" label="Add option E: I don't know / skip" defaultChecked={initial?.skipOption ?? paper?.skipOption ?? false} hint="For PPMET. Added to every question, scores 0 and never counts as wrong. Questions need exactly 4 options." />
          {fe.skipOption && <p className="mt-1 text-sm text-red-700">{fe.skipOption}</p>}
        </div>
        {fe.shuffleQuestions && <p className="text-sm text-red-700 sm:col-span-2">{fe.shuffleQuestions}</p>}
      </div>

      <SelectField name="showAnswers" label="Show correct answers and explanations" options={POLICIES} defaultValue={initial?.showAnswers ?? "immediate"} required error={fe.showAnswers} hint="Scores are always shown straight after submitting." />
      <TextArea name="instructions" label="Instructions" defaultValue={initial?.instructions} rows={4} error={fe.instructions} hint="Shown before the student starts. Marking for each section is listed automatically." />
      <div><SubmitButton pending={pending}>{id ? "Save details" : "Create test"}</SubmitButton></div>
    </form>
  );
}
