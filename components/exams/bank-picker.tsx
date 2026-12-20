"use client";

import { useEffect, useState } from "react";
import { FormAlert } from "@/components/admin/form-alert";
import { SubmitButton } from "@/components/admin/submit-button";
import { useAdminAction } from "@/components/admin/use-admin-action";
import type { AdminFormState } from "@/lib/admin/form-data";
import type { QuestionRow } from "@/lib/questions/questions";

/** Tick questions from the filtered bank and add them to a section. Questions already in the test can't be ticked. */
export function BankPicker({ action, testId, sections, section, rows, inTest }: {
  action: (prev: AdminFormState, fd: FormData) => Promise<AdminFormState>;
  testId: string;
  sections: { key: string; name: string }[];
  section: string;
  rows: QuestionRow[];
  inTest: string[];
}) {
  const { state, pending, formProps } = useAdminAction(action, { resetOnSuccess: true });
  const used = new Set(inTest);
  const free = rows.filter((r) => !used.has(r.id));
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const toggle = (id: string, on: boolean) => setPicked((p) => { const n = new Set(p); if (on) n.add(id); else n.delete(id); return n; });
  const allOn = free.length > 0 && free.every((r) => picked.has(r.id));
  // Boxes ticked before the page had finished loading changed nothing here: count them now.
  useEffect(() => {
    const form = formProps.ref.current;
    if (!form) return;
    const ids = form.querySelector<HTMLInputElement>("input[data-tick-all]")?.checked
      ? free.map((r) => r.id)
      : [...form.querySelectorAll<HTMLInputElement>("input[name=questionId]:checked:not(:disabled)")].map((i) => i.value);
    // The ticks live only in the page, outside React, until this first read.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (ids.length) setPicked(new Set(ids));
    // Only once, when the picker first appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <form {...formProps} onSubmit={(e) => { formProps.onSubmit(e); setPicked(new Set()); }} className="grid gap-4">
      <input type="hidden" name="id" value={testId} />
      <FormAlert state={state} />
      <div className="flex flex-wrap items-end gap-4 rounded-2xl border border-navy-100 bg-white p-4">
        <div>
          <label htmlFor="pick-section" className="text-sm font-semibold text-navy-900">Add to section</label>
          <select id="pick-section" name="sectionKey" defaultValue={section} className="mt-1.5 block min-h-11 rounded-lg border border-navy-200 bg-white px-3 text-navy-900">
            {sections.map((s) => <option key={s.key} value={s.key}>{s.name}</option>)}
          </select>
        </div>
        <label className="flex min-h-11 items-center gap-2 text-sm font-medium text-navy-900">
          <input type="checkbox" data-tick-all checked={allOn} disabled={free.length === 0} onChange={(e) => setPicked(e.target.checked ? new Set(free.map((r) => r.id)) : new Set())} className="h-5 w-5 accent-navy-900" />
          Tick all on this page
        </label>
        <div className="ml-auto"><SubmitButton pending={pending}>{picked.size ? `Add ${picked.size} selected` : "Add selected"}</SubmitButton></div>
      </div>
      <ul className="grid gap-2">
        {rows.map((q) => {
          const isUsed = used.has(q.id);
          return (
            <li key={q.id}>
              <label className={`flex gap-3 rounded-xl border p-3 ${isUsed ? "border-navy-100 bg-slate-50" : "cursor-pointer border-navy-100 bg-white hover:border-gold-300"}`}>
                <input
                  type="checkbox"
                  name="questionId"
                  value={q.id}
                  disabled={isUsed}
                  checked={isUsed || picked.has(q.id)}
                  onChange={(e) => toggle(q.id, e.target.checked)}
                  className="mt-0.5 h-5 w-5 shrink-0 accent-navy-900"
                />
                <span className="min-w-0">
                  <span className="block text-sm text-navy-900 [overflow-wrap:anywhere]">{q.excerpt}</span>
                  <span className="mt-0.5 block text-xs text-slate-600">
                    {[q.subject, q.chapter, q.topic, q.difficultyLabel].filter(Boolean).join(" · ")}
                    {isUsed && <strong className="ml-2 text-navy-800">In this test</strong>}
                  </span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </form>
  );
}
