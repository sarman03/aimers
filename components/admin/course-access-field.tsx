"use client";

import { useId, useRef } from "react";
import type { AccessOption } from "@/lib/admin/catalog/access";
import { useReady } from "@/lib/ui/use-ready";

const btn = "inline-flex min-h-11 items-center rounded-lg border border-navy-200 px-3 text-sm font-semibold text-navy-900 hover:bg-navy-50";

/** Tick the courses to unlock, or press "All courses". Plain checkboxes named batchIds, so a form reset works as usual. */
export function CourseAccessField({ options, defaultCourseId, error }: { options: AccessOption[]; defaultCourseId?: string; error?: string }) {
  const ready = useReady();
  const errorId = useId();
  const ref = useRef<HTMLFieldSetElement>(null);
  const boxes = () => [...(ref.current?.querySelectorAll<HTMLInputElement>('input[name="batchIds"]') ?? [])];
  const tickAll = () => {
    const all = boxes();
    const chosen = new Set(all.filter((b) => b.checked).map((b) => b.dataset.course)); // keep a batch already picked for a course
    for (const b of all) if (b.dataset.all && !chosen.has(b.dataset.course)) b.checked = true;
  };
  return (
    <fieldset ref={ref} aria-describedby={error ? errorId : undefined}>
      <legend className="text-sm font-semibold text-navy-900">Courses to unlock</legend>
      {options.length === 0 ? (
        <p className="mt-1.5 text-sm text-slate-600">No course has a batch yet. Add one under Courses first.</p>
      ) : (
        <>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" disabled={!ready} onClick={tickAll} className={btn}>All courses</button>
            <button type="button" disabled={!ready} onClick={() => boxes().forEach((b) => { b.checked = false; })} className={btn}>Clear</button>
          </div>
          <div className="mt-2 grid gap-2">
            {options.map((o, i) => (
              <label key={o.batchId} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-navy-100 px-4 py-2 text-sm text-navy-900 has-[:checked]:border-gold-500 has-[:checked]:bg-gold-50">
                <input
                  type="checkbox" name="batchIds" value={o.batchId} data-course={o.courseId} data-all={o.inAll || undefined}
                  defaultChecked={o.inAll && o.courseId === defaultCourseId} aria-invalid={error && i === 0 ? true : undefined} className="h-5 w-5 shrink-0 accent-navy-900"
                />
                <span><span className="font-semibold">{o.course}</span> · {o.batch}{o.note && <span className="text-slate-600"> ({o.note})</span>}</span>
              </label>
            ))}
          </div>
        </>
      )}
      {error && <p id={errorId} className="mt-1 text-sm text-red-700">{error}</p>}
    </fieldset>
  );
}
