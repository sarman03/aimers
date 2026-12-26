"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { CheckboxField, CheckboxGroup, DateTimeField, NumberField, SelectField, TextArea, TextField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import type { AdminFormState } from "@/lib/admin/form-data";
import type { StaffTestDetail, TestBatchOption } from "@/lib/exams/builder";
import { AREA_TEXT, TEST_AREAS, type TestArea } from "@/lib/exams/area";
import { ANSWER_POLICY_LABELS, TEST_TYPE_LABELS } from "@/lib/exams/labels";
import { PATTERNS, type PatternKey } from "@/lib/exams/patterns";

const TYPES = Object.entries(TEST_TYPE_LABELS).map(([value, label]) => ({ value, label }));
const POLICIES = Object.entries(ANSWER_POLICY_LABELS).map(([value, label]) => ({ value, label }));

/** Fields kept under "More settings". It opens when one of them has a problem. */
const MORE = ["maxAttempts", "passingPercent", "shuffleQuestions", "shuffleOptions", "skipOption", "showAnswers", "instructions"];

/**
 * Who gets the test. Both lists stay on the page, so switching back keeps what was ticked; only the chosen one is sent.
 * With nothing to choose for one group, only the other is offered.
 */
function WhoGetsIt({ options, chosen, onChoose, batches, error }: {
  options: Record<TestArea, TestBatchOption[]>; chosen: TestArea; onChoose: (a: TestArea) => void; batches: string[]; error?: string;
}) {
  const offered = TEST_AREAS.filter((a) => a === chosen || options[a].length > 0);
  return (
    <fieldset className="@container grid gap-3">
      <legend className="mb-1.5 text-sm font-semibold text-navy-900">Who gets it?</legend>
      {offered.length === 1 ? (
        <>
          <input type="hidden" name="area" value={chosen} />
          <p className="text-sm text-navy-900">{AREA_TEXT[chosen].who}. <span className="text-slate-600">{AREA_TEXT[chosen].hint}</span></p>
        </>
      ) : (
        <div className="grid gap-3 @md:grid-cols-2">
          {offered.map((a) => (
            <label key={a} className="flex cursor-pointer items-start gap-3 rounded-xl border-2 border-navy-100 p-3 hover:border-navy-300 has-checked:border-navy-900 has-checked:bg-navy-50">
              <input type="radio" name="area" value={a} checked={a === chosen} onChange={() => onChoose(a)} className="mt-0.5 h-5 w-5 shrink-0 accent-navy-900" />
              <span className="text-sm font-semibold text-navy-900">{AREA_TEXT[a].who}<span className="mt-0.5 block text-xs font-normal text-slate-600">{AREA_TEXT[a].hint}</span></span>
            </label>
          ))}
        </div>
      )}
      {offered.map((a) => (
        <fieldset key={a} disabled={a !== chosen} hidden={a !== chosen}>
          <CheckboxGroup name="batches" legend={AREA_TEXT[a].chooseLegend} options={options[a]} defaultValues={batches.length === 0 && a === "series" && options.series.length === 1 ? [options.series[0].value] : batches} error={a === chosen ? error : undefined} />
        </fieldset>
      ))}
    </fieldset>
  );
}

export function TestDetailsForm({ action, area, id, initial, pattern, plan, options, locked }: {
  action: (prev: AdminFormState, fd: FormData) => Promise<AdminFormState>;
  /** An existing test only: who it is for now. */
  area?: TestArea;
  id?: string;
  initial?: StaffTestDetail["form"];
  /** A new test only: the paper to start from. Its sections are added when the test is made. */
  pattern?: PatternKey;
  /** A new test only: the planned test it becomes. */
  plan?: { id: string; title: string; type: string; area: TestArea; batches: string[]; day: string; days: string };
  options: Record<TestArea, TestBatchOption[]>;
  /** Students have taken the test: duration and shuffling can't change. */
  locked?: boolean;
}) {
  const { state, pending, fe, formProps } = useAdminAction(action);
  const paper = pattern && PATTERNS[pattern];
  const first = area ?? plan?.area ?? (options.series.length > 0 || options.course.length === 0 ? "series" : "course");
  const [chosen, setChosen] = useState<TestArea>(first);
  const more = useRef<HTMLDetailsElement>(null);
  // Before the form moves to the first problem, which can't be reached while its section is closed.
  useLayoutEffect(() => {
    if (more.current && MORE.some((f) => state.fieldErrors?.[f])) more.current.open = true;
  }, [state]);
  return (
    <form {...formProps} onReset={() => setChosen(first)} className="grid max-w-3xl gap-5 rounded-2xl border border-navy-100 bg-white p-5 sm:p-6">
      <FormAlert state={state} />
      {id && <input type="hidden" name="id" value={id} />}
      {pattern && <input type="hidden" name="pattern" value={pattern} />}
      {plan && <input type="hidden" name="plan" value={plan.id} />}
      <WhoGetsIt options={options} chosen={chosen} onChoose={setChosen} batches={initial?.batches ?? plan?.batches ?? []} error={fe.batches} />
      <CheckboxField name="isFree" label="Free test: any signed-in student can take it" defaultChecked={initial?.isFree} />
      <TextField name="title" label="Title" defaultValue={initial?.title ?? plan?.title} required error={fe.title} placeholder="Biology test 1: Cell" />
      <div className="grid gap-5 sm:grid-cols-2">
        <SelectField name="type" label="Type" options={TYPES} defaultValue={initial?.type ?? plan?.type ?? (paper ? "mock" : "chapter")} required error={fe.type} />
        <NumberField name="durationMin" label="Duration (minutes)" defaultValue={initial?.durationMin ?? paper?.durationMin ?? 60} min={5} max={300} required error={fe.durationMin} hint={locked ? "Fixed: students have taken this test." : "5 to 300 minutes."} />
      </div>

      <fieldset className="grid gap-5 sm:grid-cols-2">
        <legend className="mb-1 text-sm font-semibold text-navy-900">Window <span className="font-normal text-slate-600">(optional, India time)</span></legend>
        <DateTimeField name="windowStart" label="Opens" defaultValue={initial?.windowStart ?? (plan && `${plan.day}T10:00`)} error={fe.windowStart} hint={plan && `Planned for ${plan.days}. 10:00 am is only a suggestion: set the real time.`} />
        <DateTimeField name="windowEnd" label="Closes" defaultValue={initial?.windowEnd} error={fe.windowEnd} hint="Time left is cut short if a student starts close to this." />
      </fieldset>

      <details ref={more} onInvalidCapture={(e) => { e.currentTarget.open = true; }} className="rounded-xl border border-navy-100 px-4">
        <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-navy-900">More settings <span className="font-normal text-slate-600">(attempts, pass mark, shuffling, option E, answers, instructions)</span></summary>
        <div className="grid gap-5 pb-5 pt-2">
          <div className="grid gap-5 sm:grid-cols-2">
            <NumberField name="maxAttempts" label="Attempts allowed" defaultValue={initial?.maxAttempts ?? 1} min={1} max={20} required error={fe.maxAttempts} />
            <NumberField name="passingPercent" label="Pass mark (%)" defaultValue={initial?.passingPercent ?? null} min={0} max={100} error={fe.passingPercent} hint="Optional. Leave blank for no pass or fail." />
          </div>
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
        </div>
      </details>
      <div><SubmitButton pending={pending}>{id ? "Save details" : "Create test"}</SubmitButton></div>
    </form>
  );
}
