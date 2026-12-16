import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const inputClass =
  "mt-1.5 block min-h-11 w-full rounded-lg border border-navy-200 bg-white px-3 py-2 text-navy-900 aria-[invalid=true]:border-red-500";

/** idPrefix keeps element ids unique when the same form renders several times on one page (e.g. one form per batch). */
type Base = { name: string; label: string; error?: string; hint?: string; className?: string; idPrefix?: string };

function a11y({ name, error, hint, idPrefix = "" }: Base) {
  const id = `${idPrefix}${name}`;
  const ids = [error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean).join(" ");
  return { id, name, "aria-invalid": error ? true : undefined, "aria-describedby": ids || undefined };
}

function Wrap({ name, label, error, hint, className, idPrefix = "", children }: Base & { children: ReactNode }) {
  const id = `${idPrefix}${name}`;
  return (
    <div className={className}>
      <label htmlFor={id} className="text-sm font-semibold text-navy-900">{label}</label>
      {children}
      {hint && <p id={`${id}-hint`} className="mt-1 text-xs text-slate-600">{hint}</p>}
      {error && <p id={`${id}-error`} className="mt-1 text-sm text-red-700">{error}</p>}
    </div>
  );
}

export function TextField(p: Base & { defaultValue?: string; required?: boolean; placeholder?: string; type?: "text" | "email" | "url" }) {
  return (
    <Wrap {...p}>
      <input {...a11y(p)} type={p.type ?? "text"} defaultValue={p.defaultValue} required={p.required} placeholder={p.placeholder} className={inputClass} />
    </Wrap>
  );
}

export function TextArea(p: Base & { defaultValue?: string; rows?: number; required?: boolean; placeholder?: string }) {
  return (
    <Wrap {...p}>
      <textarea {...a11y(p)} rows={p.rows ?? 4} defaultValue={p.defaultValue} required={p.required} placeholder={p.placeholder} className={cn(inputClass, "py-2.5")} />
    </Wrap>
  );
}

export function NumberField(p: Base & { defaultValue?: number | null; min?: number; max?: number; required?: boolean }) {
  return (
    <Wrap {...p}>
      <input {...a11y(p)} type="number" inputMode="numeric" step={1} min={p.min} max={p.max} defaultValue={p.defaultValue ?? ""} required={p.required} className={inputClass} />
    </Wrap>
  );
}

export function DateField(p: Base & { defaultValue?: string; required?: boolean }) {
  return (
    <Wrap {...p}>
      <input {...a11y(p)} type="date" defaultValue={p.defaultValue} required={p.required} className={inputClass} />
    </Wrap>
  );
}

export function SelectField(p: Base & { options: { value: string; label: string }[]; defaultValue?: string; required?: boolean; placeholder?: string }) {
  return (
    <Wrap {...p}>
      <select {...a11y(p)} defaultValue={p.defaultValue ?? ""} required={p.required} className={inputClass}>
        <option value="" disabled>{p.placeholder ?? "Choose…"}</option>
        {p.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </Wrap>
  );
}

export function CheckboxField({ name, label, defaultChecked, hint, idPrefix = "" }: { name: string; label: string; defaultChecked?: boolean; hint?: string; idPrefix?: string }) {
  const hintId = `${idPrefix}${name}-hint`;
  return (
    <div>
      <label className="flex min-h-11 items-center gap-3 text-sm font-medium text-navy-900">
        <input type="checkbox" name={name} defaultChecked={defaultChecked} className="h-5 w-5 accent-navy-900" aria-describedby={hint ? hintId : undefined} />
        {label}
      </label>
      {hint && <p id={hintId} className="-mt-1 text-xs text-slate-600">{hint}</p>}
    </div>
  );
}

export function CheckboxGroup({ name, legend, options, defaultValues = [], error }: { name: string; legend: string; options: { value: string; label: string }[]; defaultValues?: string[]; error?: string }) {
  return (
    <fieldset aria-describedby={error ? `${name}-error` : undefined}>
      <legend className="text-sm font-semibold text-navy-900">{legend}</legend>
      {options.length === 0 ? (
        <p className="mt-1.5 text-sm text-slate-600">Nothing to choose yet.</p>
      ) : (
        <div className="mt-1.5 grid gap-x-4 sm:grid-cols-2">
          {options.map((o) => (
            <label key={o.value} className="flex min-h-11 items-center gap-3 text-sm text-navy-900">
              <input type="checkbox" name={name} value={o.value} defaultChecked={defaultValues.includes(o.value)} className="h-5 w-5 accent-navy-900" />
              {o.label}
            </label>
          ))}
        </div>
      )}
      {error && <p id={`${name}-error`} className="mt-1 text-sm text-red-700">{error}</p>}
    </fieldset>
  );
}
