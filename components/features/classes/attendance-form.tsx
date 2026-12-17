"use client";

import { useState } from "react";
import { FormAlert } from "@/components/admin/form-alert";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { Button } from "@/components/ui/button";
import type { AdminFormState } from "@/lib/admin/form-data";
import type { SheetRow } from "@/lib/classes/attendance";
import type { AttendanceMark } from "@/lib/db/models/attendance";
import { formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";

type Action = (prev: AdminFormState, fd: FormData) => Promise<AdminFormState>;

const OPTIONS: { value: AttendanceMark; label: string; on: string }[] = [
  { value: "present", label: "Present", on: "has-[:checked]:border-emerald-600 has-[:checked]:bg-emerald-600 has-[:checked]:text-white" },
  { value: "late", label: "Late", on: "has-[:checked]:border-gold-500 has-[:checked]:bg-gold-400 has-[:checked]:text-night" },
  { value: "absent", label: "Absent", on: "has-[:checked]:border-red-600 has-[:checked]:bg-red-600 has-[:checked]:text-white" },
];

function joinedText(r: SheetRow): string {
  if (!r.firstJoinAt) return "Didn't click Join";
  const more = r.joins > 1 ? ` (${r.joins} times)` : "";
  return `Clicked Join at ${formatTime(r.firstJoinAt)}${more}`;
}

export function AttendanceForm({ action, classId, rows }: { action: Action; classId: string; rows: SheetRow[] }) {
  const { state, pending, formProps } = useAdminAction(action);
  const initial = () => Object.fromEntries(rows.map((r) => [r.studentId, r.saved ?? r.suggested])) as Record<string, AttendanceMark>;
  const [marks, setMarks] = useState<Record<string, AttendanceMark>>(initial);
  // The batch helps only when the class spans more than one.
  const showBatch = new Set(rows.map((r) => r.batch)).size > 1;
  const count = (m: AttendanceMark) => rows.filter((r) => marks[r.studentId] === m).length;
  const setAll = (fn: (r: SheetRow) => AttendanceMark) => setMarks(Object.fromEntries(rows.map((r) => [r.studentId, fn(r)])));

  return (
    <form {...formProps} className="grid gap-5">
      <input type="hidden" name="id" value={classId} />
      <FormAlert state={state} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-700" aria-live="polite">
          <span className="font-semibold text-emerald-800">{count("present")} present</span>,{" "}
          <span className="font-semibold text-gold-700">{count("late")} late</span>,{" "}
          <span className="font-semibold text-red-800">{count("absent")} absent</span>
          {` (${rows.length} ${rows.length === 1 ? "student" : "students"})`}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setAll(() => "present")}>Mark everyone present</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => setAll((r) => r.suggested)}>Use Join clicks</Button>
        </div>
      </div>

      <ul className="divide-y divide-navy-100 overflow-hidden rounded-[20px] border border-navy-100 bg-white">
        {rows.map((r) => (
          <li key={r.studentId} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div className="min-w-0">
              <p className="font-semibold text-navy-900">{r.name}</p>
              <p className="text-sm text-slate-600 [overflow-wrap:anywhere]">
                {joinedText(r)}
                {showBatch && r.batch && <span className="block text-slate-500">{r.batch}</span>}
              </p>
            </div>
            <fieldset className="shrink-0">
              <legend className="sr-only">{r.name}</legend>
              <div className="inline-flex gap-1.5">
                {OPTIONS.map((o) => (
                  <label
                    key={o.value}
                    className={cn(
                      "inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-navy-200 bg-white px-3.5 text-sm font-semibold text-navy-900 hover:bg-navy-50",
                      "has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-navy-700",
                      o.on,
                    )}
                  >
                    <input
                      type="radio"
                      className="sr-only"
                      name={`mark_${r.studentId}`}
                      value={o.value}
                      checked={marks[r.studentId] === o.value}
                      onChange={() => setMarks((m) => ({ ...m, [r.studentId]: o.value }))}
                    />
                    {o.label}
                  </label>
                ))}
              </div>
            </fieldset>
          </li>
        ))}
      </ul>

      <div>
        <Button type="submit" disabled={pending} aria-disabled={pending}>{pending ? "Saving…" : "Save attendance"}</Button>
      </div>
    </form>
  );
}
