"use client";

import { Plus, X } from "lucide-react";
import { useState } from "react";
import { NumberField, SelectField, TextArea } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import type { AdminFormState } from "@/lib/admin/form-data";
import { DIFFICULTY_LABELS, MAX_OPTIONS, MIN_OPTIONS, OPTION_LETTERS } from "@/lib/questions/labels";
import type { QuestionDetail, QuestionFormOptions } from "@/lib/questions/questions";
import { QuestionImageField } from "./question-image-field";

type Option = { id: string; text: string; image: string | null };
const DIFFICULTIES = Object.entries(DIFFICULTY_LABELS).map(([value, label]) => ({ value, label }));

function randomId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function QuestionForm({ action, initial, options, seedIds }: {
  action: (prev: AdminFormState, fd: FormData) => Promise<AdminFormState>;
  initial?: QuestionDetail;
  options: QuestionFormOptions;
  /** Ids for the four blank options of a new question, made on the server. */
  seedIds?: string[];
}) {
  const { state, pending, fe, formProps } = useAdminAction(action);
  const [image, setImage] = useState<string | null>(initial?.image ?? null);
  const [opts, setOpts] = useState<Option[]>(initial?.options ?? (seedIds ?? []).map((id) => ({ id, text: "", image: null })));
  const [correct, setCorrect] = useState(initial?.correctOptionId ?? "");
  const [subjectId, setSubjectId] = useState(initial?.subjectId ?? "");
  const [chapterId, setChapterId] = useState(initial?.chapterId ?? "");
  const chapters = options.chapters.filter((c) => c.parent === subjectId);
  const topics = options.topics.filter((t) => t.parent === chapterId);
  const update = (i: number, patch: Partial<Option>) => setOpts((list) => list.map((o, j) => (j === i ? { ...o, ...patch } : o)));
  const optionsError = fe.options ?? fe.correctOptionId;

  return (
    <form {...formProps} className="grid max-w-3xl gap-5 rounded-2xl border border-navy-100 bg-white p-5 sm:p-6">
      <FormAlert state={state} />
      {initial && <input type="hidden" name="id" value={initial.id} />}

      <div>
        <TextArea name="text" label="Question" defaultValue={initial?.text} rows={4} required error={fe.text} hint="Line breaks are kept. Put formulas and diagrams in an image." />
        <div className="mt-1"><QuestionImageField name="image" label="Question image" value={image} onChange={setImage} /></div>
        {fe.image && <p className="mt-1 text-sm text-red-700">{fe.image}</p>}
      </div>

      <fieldset aria-describedby={optionsError ? "options-error" : undefined}>
        <legend className="text-sm font-semibold text-navy-900">Options</legend>
        <p className="mt-1 text-xs text-slate-600">Select the correct answer. {MIN_OPTIONS}–{MAX_OPTIONS} options; each needs text or an image.</p>
        <ol className="mt-3 grid gap-3">
          {opts.map((o, i) => {
            const letter = OPTION_LETTERS[i];
            return (
              <li key={o.id} className={`rounded-xl border p-3 ${correct === o.id ? "border-emerald-600 bg-emerald-50/60" : "border-navy-100"}`}>
                <input type="hidden" name="optionId" value={o.id} />
                <div className="flex flex-wrap items-start gap-3">
                  <span aria-hidden className="mt-2.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-navy-900 text-sm font-bold text-white">{letter}</span>
                  <div className="min-w-0 flex-1">
                    <label htmlFor={`opt-${o.id}`} className="sr-only">Option {letter} text</label>
                    <textarea
                      id={`opt-${o.id}`}
                      name="optionText"
                      rows={1}
                      value={o.text}
                      onChange={(e) => update(i, { text: e.target.value })}
                      className="block min-h-11 w-full rounded-lg border border-navy-200 bg-white px-3 py-2.5 text-navy-900"
                      placeholder={`Option ${letter}`}
                    />
                    <QuestionImageField name="optionImage" label={`Option ${letter} image`} value={o.image} onChange={(url) => update(i, { image: url })} />
                  </div>
                </div>
                <div className="mt-1 flex flex-wrap items-center justify-between gap-2 pl-10">
                  <label className="flex min-h-11 items-center gap-2 text-sm font-medium text-navy-900">
                    <input type="radio" name="correctOptionId" value={o.id} checked={correct === o.id} onChange={() => setCorrect(o.id)} className="h-5 w-5 accent-emerald-700" />
                    Option {letter} is correct
                  </label>
                  {opts.length > MIN_OPTIONS && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpts((list) => list.filter((_, j) => j !== i));
                        if (correct === o.id) setCorrect("");
                      }}
                      className="inline-flex min-h-11 items-center gap-1 rounded-lg px-3 text-sm font-semibold text-red-700 hover:bg-red-50"
                    >
                      <X className="h-4 w-4" aria-hidden /> Remove option {letter}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
        {opts.length < MAX_OPTIONS && (
          <button type="button" onClick={() => setOpts((list) => [...list, { id: randomId(), text: "", image: null }])} className="mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-navy-200 px-4 text-sm font-semibold text-navy-900 hover:bg-navy-50">
            <Plus className="h-4 w-4" aria-hidden /> Add option
          </button>
        )}
        {optionsError && <p id="options-error" className="mt-2 text-sm text-red-700">{optionsError}</p>}
      </fieldset>

      <TextArea name="explanation" label="Explanation (optional)" defaultValue={initial?.explanation} rows={3} error={fe.explanation} hint="Shown to students with the answers after a test." />

      <div
        className="grid gap-4 sm:grid-cols-2"
        onChange={(e) => {
          const t = e.target;
          if (!(t instanceof HTMLSelectElement)) return;
          if (t.name === "subjectId") { setSubjectId(t.value); setChapterId(""); }
          if (t.name === "chapterId") setChapterId(t.value);
        }}
      >
        <SelectField name="subjectId" label="Subject" options={options.subjects} defaultValue={initial?.subjectId} required placeholder="Choose a subject" error={fe.subjectId} />
        <SelectField name="examCategoryId" label="Exam (optional)" options={options.exams} defaultValue={initial?.examCategoryId ?? ""} placeholder="Any exam" error={fe.examCategoryId} />
        <SelectField key={`c-${subjectId}`} name="chapterId" label="Chapter (optional)" options={chapters} defaultValue={subjectId === initial?.subjectId ? initial?.chapterId : ""} placeholder={subjectId ? "Whole subject" : "Choose a subject first"} error={fe.chapterId} />
        <SelectField key={`t-${chapterId}`} name="topicId" label="Topic (optional)" options={topics} defaultValue={chapterId === initial?.chapterId ? initial?.topicId : ""} placeholder={chapterId ? "Whole chapter" : "Choose a chapter first"} error={fe.topicId} />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <SelectField name="difficulty" label="Difficulty" options={DIFFICULTIES} defaultValue={initial?.difficulty ?? "medium"} required error={fe.difficulty} />
        <NumberField name="defaultMarks" label="Marks" defaultValue={initial?.defaultMarks ?? 1} min={0} max={100} step={0.25} error={fe.defaultMarks} hint="Tests can override this." />
        <NumberField name="defaultNegative" label="Negative marks" defaultValue={initial?.defaultNegative ?? 0} min={0} max={100} step={0.25} error={fe.defaultNegative} hint="Taken off for a wrong answer." />
      </div>
      <div><SubmitButton pending={pending}>{initial ? "Save changes" : "Save question"}</SubmitButton></div>
    </form>
  );
}
