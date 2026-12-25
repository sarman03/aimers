"use client";

import { useId, useRef, useState } from "react";
import { DateField, NumberField } from "@/components/admin/fields";
import { formatINR } from "@/lib/format";

const btn = "inline-flex min-h-11 items-center rounded-lg border border-navy-200 px-3 text-sm font-semibold text-navy-900 hover:bg-navy-50 disabled:opacity-50";

type Row = { amount: number; date: string };

/**
 * The total fee and the instalments still to come. `paid` is what has been received (or is being recorded now), in
 * rupees. Shows whether it all adds up while the admin types; the server checks it again.
 */
export function InstalmentFields({ paid, max, initial, errors }: { paid: number; max: number; initial?: { total: number; parts: Row[] }; errors: Record<string, string> }) {
  const [count, setCount] = useState(initial?.parts.length || 1);
  const [sums, setSums] = useState({ total: initial?.total ?? 0, rest: initial?.parts.reduce((n, p) => n + p.amount, 0) ?? 0 });
  const ref = useRef<HTMLDivElement>(null);
  const errorId = useId();
  const input = (name: string) => ref.current?.querySelector<HTMLInputElement>(`input[name="${name}"]`);
  const amounts = (n: number) => Array.from({ length: n }, (_, i) => input(`due${i}_amount`));
  const recount = (n = count) => setSums({ total: Number(input("planTotal")?.value) || 0, rest: amounts(n).reduce((s, el) => s + (Number(el?.value) || 0), 0) });
  const split = () => {
    const left = (Number(input("planTotal")?.value) || 0) - paid;
    if (left < count) return;
    const each = Math.floor(left / count);
    amounts(count).forEach((el, i) => { if (el) el.value = String(i === count - 1 ? left - each * (count - 1) : each); });
    recount();
  };
  const missing = sums.total - paid - sums.rest;
  return (
    <div ref={ref} onInput={() => recount()} className="grid gap-4">
      <NumberField name="planTotal" label="Total fee in instalments (₹)" min={1} max={5000000} defaultValue={initial?.total} required error={errors.planTotal} hint="The full amount they will pay, including any extra for paying in instalments." className="sm:max-w-xs" />
      <div role="group" aria-label="Remaining instalments" aria-describedby={errors.parts ? errorId : undefined} className="grid gap-3">
        {Array.from({ length: count }, (_, i) => (
          <div key={i} role="group" aria-label={`Remaining instalment ${i + 1}`} className="grid gap-3 rounded-xl border border-navy-100 bg-mist/40 p-3 sm:grid-cols-[1fr_1fr_1fr] sm:items-center">
            <p className="text-sm font-bold text-navy-900">Remaining instalment {i + 1}</p>
            <NumberField name={`due${i}_amount`} label="Amount (₹)" min={1} max={1000000} defaultValue={initial?.parts[i]?.amount} required />
            <DateField name={`due${i}_date`} label="Due date" defaultValue={initial?.parts[i]?.date} required />
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btn} disabled={count >= max} onClick={() => setCount(count + 1)}>Add an instalment</button>
        <button type="button" className={btn} disabled={count <= 1} onClick={() => { setCount(count - 1); recount(count - 1); }}>Remove the last one</button>
        <button type="button" className={btn} disabled={sums.total <= paid} onClick={split}>Split the rest equally</button>
      </div>
      {sums.total > 0 && (
        <p aria-live="polite" className={missing === 0 ? "text-sm font-semibold text-emerald-800" : "text-sm font-semibold text-amber-900"}>
          {formatINR(paid)} now or already paid + {formatINR(sums.rest)} to come = {formatINR(paid + sums.rest)}.{" "}
          {missing === 0 ? "This matches the total." : `${formatINR(Math.abs(missing))} ${missing > 0 ? "is missing" : "too much"}.`}
        </p>
      )}
      {errors.parts && <p id={errorId} role="alert" className="text-sm text-red-700">{errors.parts}</p>}
    </div>
  );
}
