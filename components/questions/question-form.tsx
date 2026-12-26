"use client";

import { Plus, Trash2, X } from "lucide-react";
import { useRef, useState } from "react";
import { NumberField, SelectField, TextArea } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import type { AdminFormState } from "@/lib/admin/form-data";
import { DIFFICULTY_LABELS, MAX_OPTIONS, MAX_QUESTIONS_AT_ONCE, MIN_OPTIONS, OPTION_LETTERS } from "@/lib/questions/labels";
import type { QuestionDetail, QuestionFormOptions } from "@/lib/questions/questions";
import { QuestionImageField } from "./question-image-field";

type Option = { id: string; text: string; image: string | null };
const DIFFICULTIES = Object.entries(DIFFICULTY_LABELS).map(([value, label]) => ({ value, label }));

function randomId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * One question's own fields: text, image, options with the correct one, and the explanation. Field names end in
 * `suffix`, so several questions can share one form ("text_2", "optionId_2"…).
 */
function QuestionBody({ initial, seedIds, fe, suffix = "" }: { initial?: QuestionDetail; seedIds: string[]; fe: Record<string, string>; suffix?: string }) {
  const [image, setImage] = useState<string | null>(initial?.image ?? null);
  const [opts, setOpts] = useState<Option[]>(initial?.options ?? seedIds.map((id) => ({ id, text: "", image: null })));
  const [correct, setCorrect] = useState(initial?.correctOptionId ?? "");
  const update = (i: number, patch: Partial<Option>) => setOpts((list) => list.map((o, j) => (j === i ? { ...o, ...patch } : o)));
  const n = (name: string) => `${name}${suffix}`;
  const optionsError = fe[n("options")] ?? fe[n("correctOptionId")];
  const errorId = `options-error${suffix}`;

  return (
    <>
      <div>
        <TextArea name={n("text")} label="Question" defaultValue={initial?.text} rows={4} required error={fe[n("text")]} hint="Line breaks are kept. Put formulas and diagrams in an image." />
        <div className="mt-1"><QuestionImageField name={n("image")} label="Question image" value={image} onChange={setImage} /></div>
        {fe[n("image")] && <p className="mt-1 text-sm text-red-700">{fe[n("image")]}</p>}
      </div>

      <fieldset aria-describedby={optionsError ? errorId : undefined}>
        <legend className="text-sm font-semibold text-navy-900">Options</legend>
        <p className="mt-1 text-xs text-slate-600">Select the correct answer. {MIN_OPTIONS}–{MAX_OPTIONS} options, each with text or an image; empty ones are left out.</p>
        <ol className="mt-3 grid gap-3">
          {opts.map((o, i) => {
            const letter = OPTION_LETTERS[i];
            return (
              <li key={o.id} className={`rounded-xl border p-3 ${correct === o.id ? "border-emerald-600 bg-emerald-50/60" : "border-navy-100"}`}>
                <input type="hidden" name={n("optionId")} value={o.id} />
                <div className="flex flex-wrap items-start gap-3">
                  <span aria-hidden className="mt-2.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-navy-900 text-sm font-bold text-white">{letter}</span>
                  <div className="min-w-0 flex-1">
                    <label htmlFor={`opt-${o.id}`} className="sr-only">Option {letter} text</label>
                    <textarea
                      id={`opt-${o.id}`}
                      name={n("optionText")}
                      rows={1}
                      value={o.text}
                      onChange={(e) => update(i, { text: e.target.value })}
                      className="block min-h-11 w-full rounded-lg border border-navy-200 bg-white px-3 py-2.5 text-navy-900"
                      placeholder={`Option ${letter}`}
                    />
                    <QuestionImageField name={n("optionImage")} label={`Option ${letter} image`} value={o.image} onChange={(url) => update(i, { image: url })} />
                  </div>
                </div>
                <div className="mt-1 flex flex-wrap items-center justify-between gap-2 pl-10">
                  <label className="flex min-h-11 items-center gap-2 text-sm font-medium text-navy-900">
                    <input type="radio" name={n("correctOptionId")} value={o.id} checked={correct === o.id} onChange={() => setCorrect(o.id)} className="h-5 w-5 accent-emerald-700" />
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
        {optionsError && <p id={errorId} className="mt-2 text-sm text-red-700">{optionsError}</p>}
      </fieldset>

      <TextArea name={n("explanation")} label="Explanation (optional)" defaultValue={initial?.explanation} rows={3} error={fe[n("explanation")]} hint="Shown to students with the answers after a test." />
    </>
  );
}

/** Subject, exam, chapter, topic, difficulty and marks. */
function QuestionSettings({ options, initial, fe, marks }: { options: QuestionFormOptions; initial?: Partial<QuestionDetail>; fe: Record<string, string>; /** Already decided by the test's section, so not asked. */ marks?: { right: number; wrong: number } }) {
  const [subjectId, setSubjectId] = useState(initial?.subjectId ?? "");
  const [chapterId, setChapterId] = useState(initial?.chapterId ?? "");
  const chapters = options.chapters.filter((c) => c.parent === subjectId);
  const topics = options.topics.filter((t) => t.parent === chapterId);
  return (
    <>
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
        {marks ? (
          <>
            <input type="hidden" name="defaultMarks" value={marks.right} />
            <input type="hidden" name="defaultNegative" value={marks.wrong} />
          </>
        ) : (
          <>
            <NumberField name="defaultMarks" label="Marks" defaultValue={initial?.defaultMarks ?? 1} min={0} max={100} step={0.25} error={fe.defaultMarks} hint="Tests can override this." />
            <NumberField name="defaultNegative" label="Negative marks" defaultValue={initial?.defaultNegative ?? 0} min={0} max={100} step={0.25} error={fe.defaultNegative} hint="Taken off for a wrong answer." />
          </>
        )}
      </div>
    </>
  );
}

/** Edits one question. */
export function QuestionForm({ action, initial, options }: {
  action: (prev: AdminFormState, fd: FormData) => Promise<AdminFormState>;
  initial: QuestionDetail;
  options: QuestionFormOptions;
}) {
  const { state, pending, fe, formProps } = useAdminAction(action);
  return (
    <form {...formProps} className="grid max-w-3xl gap-5 rounded-2xl border border-navy-100 bg-white p-5 sm:p-6">
      <FormAlert state={state} />
      <input type="hidden" name="id" value={initial.id} />
      <QuestionBody initial={initial} seedIds={[]} fe={fe} />
      <QuestionSettings options={options} initial={initial} fe={fe} />
      <div><SubmitButton pending={pending}>Save changes</SubmitButton></div>
    </form>
  );
}

/**
 * Adds one or more questions in one go. Subject, chapter, difficulty and marks are chosen once for all of them; each
 * card holds one question. All are saved together, or none if one has a problem.
 */
export function NewQuestionsForm({ action, options, seedIds, section }: {
  action: (prev: AdminFormState, fd: FormData) => Promise<AdminFormState>;
  options: QuestionFormOptions;
  /** Ids for the first question's four blank options, made on the server. */
  seedIds: string[];
  /** Typed for a section of a test: they go straight into it, with its marks. */
  section?: { testId: string; key: string; subjectId?: string; marks: { right: number; wrong: number } };
}) {
  const { state, pending, fe, formProps } = useAdminAction(action);
  const next = useRef(2);
  const [cards, setCards] = useState([{ key: "1", seed: seedIds }]);
  const add = () => {
    const key = String(next.current++);
    setCards((list) => [...list, { key, seed: Array.from({ length: 4 }, randomId) }]);
    // Take them to the new card's question box.
    requestAnimationFrame(() => document.getElementById(`question-${key}`)?.querySelector("textarea")?.focus());
  };
  const count = cards.length;

  return (
    <form {...formProps} className="grid max-w-3xl gap-6">
      <FormAlert state={state} />
      {section && <input type="hidden" name="id" value={section.testId} />}
      {section && <input type="hidden" name="sectionKey" value={section.key} />}
      <section aria-labelledby="settings-title" className="grid gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:p-6">
        <div>
          <h2 id="settings-title" className="text-lg font-extrabold text-navy-900">{section ? "Subject" : "Subject and marks"}</h2>
          <p className="mt-1 text-sm text-slate-600">{count > 1 ? `These apply to all ${count} questions below.` : "These apply to every question you add below."}</p>
        </div>
        <QuestionSettings options={options} fe={fe} initial={section && { subjectId: section.subjectId }} marks={section?.marks} />
      </section>

      {cards.map((c, i) => (
        <section key={c.key} id={`question-${c.key}`} aria-labelledby={`question-${c.key}-title`} className="grid gap-5 rounded-2xl border border-navy-100 bg-white p-5 sm:p-6">
          <input type="hidden" name="q" value={c.key} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id={`question-${c.key}-title`} className="text-lg font-extrabold text-navy-900">Question {i + 1}</h2>
            {count > 1 && (
              <button
                type="button"
                onClick={() => setCards((list) => list.filter((x) => x.key !== c.key))}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-red-700 hover:bg-red-50"
              >
                <Trash2 className="h-4 w-4" aria-hidden /> Remove question {i + 1}
              </button>
            )}
          </div>
          <QuestionBody seedIds={c.seed} fe={fe} suffix={`_${c.key}`} />
        </section>
      ))}

      <div className="flex flex-wrap items-center gap-3">
        {count < MAX_QUESTIONS_AT_ONCE && (
          <button type="button" onClick={add} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-navy-200 bg-white px-4 text-sm font-semibold text-navy-900 hover:bg-navy-50">
            <Plus className="h-4 w-4" aria-hidden /> Add another question
          </button>
        )}
        <SubmitButton pending={pending}>{section ? (count > 1 ? `Add ${count} questions to the test` : "Add to the test") : count > 1 ? `Save ${count} questions` : "Save question"}</SubmitButton>
      </div>
    </form>
  );
}
