"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { CheckboxField, DateTimeField, inputClass, NumberField } from "@/components/admin/fields";
import type { AdminFormState } from "@/lib/admin/form-data";
import { isDay } from "@/lib/calendar/range";
import { describeSchedule, lastRepeatDay, repeatStarts, WEEKDAYS, weekdayOf } from "@/lib/classes/repeat";
import { istDateTime } from "@/lib/admin/dates";

type Seen = { startAt: string; repeat: boolean; days: string[] | null; until: string };

function preview({ startAt, days, until }: Seen, chosen: string[]): string {
  if (!startAt) return "Choose the first class's start time.";
  if (days && days.length === 0) return "Choose at least one day.";
  if (!isDay(until)) return "Choose the last date to see the classes.";
  const starts = repeatStarts(startAt, chosen, until);
  return starts.length < 2 ? "This makes fewer than 2 classes. Choose a later date." : describeSchedule(starts.map(istDateTime));
}

/** Start time, length, and the Repeat option with a preview of the classes it makes. For new classes only. */
export function WhenFields({ defaultStart, fe }: { defaultStart?: string; fe: Record<string, string> }) {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState<Seen>({ startAt: defaultStart ?? "", repeat: false, days: null, until: "" });
  // The fields keep their own values; this only reads them, so a cleared form (useAdminAction) can't disagree with the preview.
  const read = () => {
    const box = ref.current;
    if (!box) return;
    const input = (name: string) => box.querySelector<HTMLInputElement>(`[name="${name}"]`);
    const days = [...box.querySelectorAll<HTMLInputElement>('[name="days"]')];
    setSeen({ startAt: input("startAt")?.value ?? "", repeat: Boolean(input("repeat")?.checked), days: days.length ? days.filter((d) => d.checked).map((d) => d.value) : null, until: input("until")?.value ?? "" });
  };
  useLayoutEffect(read, []);
  const first = seen.startAt.slice(0, 10);
  const own = isDay(first) ? weekdayOf(first) : "";
  const chosen = seen.days ?? (own ? [own] : []);
  return (
    <div ref={ref} onChange={read} className="grid gap-4 sm:col-span-2 sm:grid-cols-2">
      <DateTimeField name="startAt" label={seen.repeat ? "First class starts at" : "Starts at"} defaultValue={defaultStart} required error={fe.startAt} hint="India time." />
      <NumberField name="durationMin" label="Duration (minutes)" defaultValue={60} min={15} max={60} required error={fe.durationMin} hint="Google Meet's free plan ends calls at 60 minutes." />
      <div className="sm:col-span-2"><CheckboxField name="repeat" label="Repeat every week" /></div>
      {seen.repeat && (
        <div className="grid gap-4 rounded-xl bg-navy-50/60 p-4 sm:col-span-2">
          <fieldset>
            <legend className="text-sm font-semibold text-navy-900">On these days</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {WEEKDAYS.map((d) => (
                <label key={d.value} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-navy-200 bg-white px-3 text-sm font-medium text-navy-900 has-checked:border-navy-900 has-checked:bg-navy-900 has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-navy-700">
                  <input type="checkbox" name="days" value={d.value} defaultChecked={d.value === own} aria-label={d.label} className="sr-only" />
                  {d.label.slice(0, 3)}
                </label>
              ))}
            </div>
            {fe.days && <p className="mt-1 text-sm text-red-700">{fe.days}</p>}
          </fieldset>
          <label className="text-sm font-semibold text-navy-900 sm:max-w-xs">
            Last date
            <input type="date" name="until" required min={isDay(first) ? first : undefined} max={isDay(first) ? lastRepeatDay(first) : undefined} aria-invalid={fe.until ? true : undefined} className={inputClass} />
            {fe.until && <span className="mt-1 block font-normal text-red-700">{fe.until}</span>}
          </label>
          <p role="status" className="text-sm font-semibold text-navy-900">{preview(seen, chosen)}</p>
          <p className="text-xs text-slate-600">Every class uses the same meeting link, so create it as a repeating event in Google Calendar. You can change or cancel single classes later.</p>
        </div>
      )}
    </div>
  );
}

/** The dates that clash. When scheduling, the person can leave them out. */
export function ClashList({ state, canSkip }: { state: AdminFormState; canSkip?: boolean }) {
  if (!state.clashes?.length) return null;
  return (
    <div className="mt-3 rounded-lg border border-red-100 p-3 text-sm">
      <ul className="max-h-48 list-disc overflow-y-auto pl-5 text-slate-700">{state.clashes.map((c) => <li key={c}>{c}</li>)}</ul>
      {canSkip && <CheckboxField name="skipClashes" label="Leave out these dates and schedule the rest" />}
    </div>
  );
}
