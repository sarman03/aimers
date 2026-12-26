"use client";

import { ArrowDown, ArrowUp, Shuffle, Trash2 } from "lucide-react";
import { useState } from "react";
import { NumberField, TextField } from "@/components/admin/fields";
import { FormAlert } from "@/components/admin/form-alert";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import type { AdminFormState } from "@/lib/admin/form-data";
import type { QuestionFormOptions } from "@/lib/questions/questions";
import { DIFFICULTY_LABELS } from "@/lib/questions/labels";

type Action = (prev: AdminFormState, fd: FormData) => Promise<AdminFormState>;
type Section = { key: string; name: string; marksPerQuestion: number; negativeMarks: number; blankMarks: number };

const iconButton = "inline-flex h-11 w-11 items-center justify-center rounded-lg text-navy-800 hover:bg-navy-50 disabled:opacity-40";

/** Name and marking for one section, or a blank form to add one. */
export function SectionForm({ action, testId, section, canRemove }: { action: Action; testId: string; section?: Section; canRemove?: boolean }) {
  const { state, pending, fe, formProps } = useAdminAction(action, {
    resetOnSuccess: !section,
    confirm: (button) => section && button?.getAttribute("value") === "remove"
      ? { title: `Remove section "${section.name}"?`, body: "Its questions are taken out of this test too.", confirmLabel: "Remove section", tone: "danger" }
      : null,
  });
  return (
    <form {...formProps} className="grid gap-3">
      <input type="hidden" name="id" value={testId} />
      {section && <input type="hidden" name="sectionKey" value={section.key} />}
      <FormAlert state={state} />
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="sm:col-span-3"><TextField name="name" label="Section name" defaultValue={section?.name ?? ""} required error={fe.name} placeholder="Chemistry" /></div>
        <NumberField name="marksPerQuestion" label="Marks per question" defaultValue={section?.marksPerQuestion ?? 4} min={0.25} max={100} step={0.25} required error={fe.marksPerQuestion} />
        <NumberField name="negativeMarks" label="Marks lost if wrong" defaultValue={section?.negativeMarks ?? 0} min={0} max={100} step={0.25} required error={fe.negativeMarks} />
        <NumberField name="blankMarks" label="Marks lost if left blank" defaultValue={section?.blankMarks ?? 0} min={0} max={100} step={0.25} required error={fe.blankMarks} />
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="submit" name="op" value={section ? "update" : "add"} disabled={pending} className="inline-flex min-h-11 items-center rounded-lg border border-navy-200 px-3 text-sm font-semibold text-navy-900 hover:bg-navy-50 disabled:opacity-60">
          {pending ? "Saving…" : section ? "Save section" : "Add section"}
        </button>
        {section && canRemove && (
          <button
            type="submit"
            name="op"
            value="remove"
            disabled={pending}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
          >
            <Trash2 className="h-4 w-4" aria-hidden /> Remove section
          </button>
        )}
      </div>
    </form>
  );
}

/** Move, swap and remove buttons for one question in a draft. */
export function QuestionOps({ action, testId, sectionKey, itemKey, number, first, last }: {
  action: Action; testId: string; sectionKey: string; itemKey: string; number: number; first: boolean; last: boolean;
}) {
  const { state, pending, formProps } = useAdminAction(action);
  return (
    <form {...formProps} className="flex flex-col items-end">
      <input type="hidden" name="id" value={testId} />
      <input type="hidden" name="sectionKey" value={sectionKey} />
      <input type="hidden" name="key" value={itemKey} />
      <div className="flex">
        <button type="submit" name="op" value="up" disabled={pending || first} aria-label={`Move question ${number} up`} className={iconButton}><ArrowUp className="h-4 w-4" aria-hidden /></button>
        <button type="submit" name="op" value="down" disabled={pending || last} aria-label={`Move question ${number} down`} className={iconButton}><ArrowDown className="h-4 w-4" aria-hidden /></button>
        <button type="submit" name="op" value="swap" disabled={pending} aria-label={`Swap question ${number} for a similar one`} title="Swap for a similar question" className={iconButton}><Shuffle className="h-4 w-4" aria-hidden /></button>
        <button type="submit" name="op" value="remove" disabled={pending} aria-label={`Remove question ${number}`} className={`${iconButton} text-red-700 hover:bg-red-50`}><Trash2 className="h-4 w-4" aria-hidden /></button>
      </div>
      {state.error && <p role="alert" className="max-w-56 text-right text-xs text-red-700">{state.error}</p>}
    </form>
  );
}

const DIFFICULTIES = Object.entries(DIFFICULTY_LABELS).map(([value, label]) => ({ value, label }));
const selectClass = "mt-1.5 block min-h-11 w-full rounded-lg border border-navy-200 bg-white px-3 py-2 text-navy-900 aria-[invalid=true]:border-red-500";

/** "Add 10 medium questions from Biology › Cell at random." */
export function RandomPickForm({ action, testId, sectionKey, options }: { action: Action; testId: string; sectionKey: string; options: QuestionFormOptions }) {
  const { state, pending, fe, formProps } = useAdminAction(action);
  const [subject, setSubject] = useState("");
  const [chapter, setChapter] = useState("");
  const chapters = options.chapters.filter((c) => c.parent === subject);
  const topics = options.topics.filter((t) => t.parent === chapter);
  const id = (n: string) => `rp-${sectionKey}-${n}`;
  return (
    <form {...formProps} className="grid gap-3" aria-label="Add questions at random">
      <input type="hidden" name="id" value={testId} />
      <input type="hidden" name="sectionKey" value={sectionKey} />
      <FormAlert state={state} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <label htmlFor={id("subject")} className="text-sm font-semibold text-navy-900">Subject</label>
          <select id={id("subject")} name="subjectId" value={subject} required aria-invalid={fe.subjectId ? true : undefined} onChange={(e) => { setSubject(e.target.value); setChapter(""); }} className={selectClass}>
            <option value="" disabled>Choose…</option>
            {options.subjects.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
          {fe.subjectId && <p className="mt-1 text-sm text-red-700">{fe.subjectId}</p>}
        </div>
        <div>
          <label htmlFor={id("chapter")} className="text-sm font-semibold text-navy-900">Chapter</label>
          <select id={id("chapter")} name="chapterId" value={chapter} onChange={(e) => setChapter(e.target.value)} disabled={!subject} className={selectClass}>
            <option value="">Any chapter</option>
            {chapters.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor={id("topic")} className="text-sm font-semibold text-navy-900">Topic</label>
          <select id={id("topic")} name="topicId" defaultValue="" key={chapter} disabled={!chapter} className={selectClass}>
            <option value="">Any topic</option>
            {topics.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor={id("difficulty")} className="text-sm font-semibold text-navy-900">Difficulty</label>
          <select id={id("difficulty")} name="difficulty" defaultValue="" className={selectClass}>
            <option value="">Any difficulty</option>
            {DIFFICULTIES.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
          </select>
        </div>
        <NumberField name="count" label="How many" defaultValue={10} min={1} max={100} required error={fe.count} />
      </div>
      <div><SubmitButton pending={pending} size="sm">Add at random</SubmitButton></div>
    </form>
  );
}
