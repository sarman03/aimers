"use client";

import { useId, useRef } from "react";
import type { AccessOption } from "@/lib/admin/catalog/access";
import { useReady } from "@/lib/ui/use-ready";

const btn = "inline-flex min-h-11 items-center rounded-lg border border-navy-200 px-3 text-sm font-semibold text-navy-900 hover:bg-navy-50";

const row = "flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-navy-100 px-4 py-2 text-sm text-navy-900 has-[:checked]:border-gold-500 has-[:checked]:bg-gold-50";

/**
 * Tick what to unlock. Courses and test series are separate groups, each with its own "All" button, and can be mixed.
 * Plain checkboxes named batchIds, so a form reset works as usual.
 */
export function CourseAccessField({ options, defaultCourseId, error }: { options: AccessOption[]; defaultCourseId?: string; error?: string }) {
  const errorId = useId();
  const groups = [
    { title: "Courses", all: "All courses", hint: "Classes, recordings, study material, and the test series each course includes.", rows: options.filter((o) => !o.isSeries) },
    { title: "Test series", all: "All test series", hint: "Tests only. No need to tick a series that is included in a course above.", rows: options.filter((o) => o.isSeries) },
  ].filter((g) => g.rows.length > 0);
  return (
    <fieldset aria-describedby={error ? errorId : undefined}>
      <legend className="text-sm font-semibold text-navy-900">What to unlock</legend>
      {groups.length === 0 && <p className="mt-1.5 text-sm text-slate-600">No course has a batch yet. Add one under Courses first.</p>}
      <div className="mt-2 grid gap-6">
        {groups.map((g, i) => <AccessGroup key={g.title} {...g} defaultCourseId={defaultCourseId} invalid={!!error && i === 0} />)}
      </div>
      {error && <p id={errorId} className="mt-1 text-sm text-red-700">{error}</p>}
    </fieldset>
  );
}

function AccessGroup({ title, all, hint, rows, defaultCourseId, invalid }: { title: string; all: string; hint: string; rows: AccessOption[]; defaultCourseId?: string; invalid: boolean }) {
  const ready = useReady();
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const boxes = () => [...(ref.current?.querySelectorAll<HTMLInputElement>('input[name="batchIds"]') ?? [])];
  const tickAll = () => {
    const list = boxes();
    const chosen = new Set(list.filter((b) => b.checked).map((b) => b.dataset.course)); // keep a batch already picked for a course
    for (const b of list) if (b.dataset.all && !chosen.has(b.dataset.course)) b.checked = true;
  };
  return (
    <div ref={ref} role="group" aria-labelledby={id}>
      <p id={id} className="text-sm font-bold text-navy-900">{title}</p>
      <p className="text-xs text-slate-600">{hint}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" disabled={!ready} onClick={tickAll} className={btn}>{all}</button>
        <button type="button" disabled={!ready} onClick={() => boxes().forEach((b) => { b.checked = false; })} className={btn}>Clear<span className="sr-only"> {title.toLowerCase()}</span></button>
      </div>
      <div className="mt-2 grid gap-2">
        {rows.map((o, i) => (
          <label key={o.batchId} className={row}>
            <input
              type="checkbox" name="batchIds" value={o.batchId} data-course={o.courseId} data-all={o.inAll || undefined}
              defaultChecked={o.inAll && o.courseId === defaultCourseId} aria-invalid={invalid && i === 0 ? true : undefined} className="h-5 w-5 shrink-0 accent-navy-900"
            />
            <span><span className="font-semibold">{o.course}</span>{!o.isSeries && ` · ${o.batch}`}{o.note && <span className="text-slate-600"> ({o.note})</span>}</span>
          </label>
        ))}
      </div>
    </div>
  );
}
