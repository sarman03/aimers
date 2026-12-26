import { useId, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export const inputClass =
  "mt-1.5 block min-h-11 w-full rounded-xl border border-navy-200 bg-white px-3.5 py-2 text-navy-900 shadow-[0_1px_2px_rgb(11_31_58/0.04)] transition placeholder:text-slate-400 hover:border-navy-300 focus:border-navy-700 focus:outline-none focus:ring-4 focus:ring-navy-100 aria-[invalid=true]:border-red-500 aria-[invalid=true]:focus:ring-red-100";

type Base = { name: string; label: string; error?: string; hint?: string; className?: string };

/**
 * Ids come from useId, never from the field name: with Cache Components, Next keeps recently visited pages mounted
 * (hidden) for back/forward, so a hard-coded id like "description" can exist twice and a label would point at the
 * hidden copy. useId also keeps repeated forms on one page (one per batch) apart.
 */
function useFieldIds(name: string) {
  return `${useId()}${name}`;
}

function a11y(id: string, { name, error, hint }: Base) {
  const ids = [error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean).join(" ");
  return { id, name, "aria-invalid": error ? true : undefined, "aria-describedby": ids || undefined };
}

function Wrap({ id, label, error, hint, className, children }: Base & { id: string; children: ReactNode }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="text-sm font-semibold text-navy-900">{label}</label>
      {children}
      {hint && <p id={`${id}-hint`} className="mt-1 text-xs text-slate-600">{hint}</p>}
      {error && <p id={`${id}-error`} className="mt-1 text-sm text-red-700">{error}</p>}
    </div>
  );
}

export function TextField(p: Base & { defaultValue?: string; required?: boolean; placeholder?: string; type?: "text" | "email" | "url" | "tel" | "password"; autoComplete?: string }) {
  const id = useFieldIds(p.name);
  return (
    <Wrap {...p} id={id}>
      <input {...a11y(id, p)} type={p.type ?? "text"} defaultValue={p.defaultValue} required={p.required} placeholder={p.placeholder} autoComplete={p.autoComplete} className={inputClass} />
    </Wrap>
  );
}

export function TextArea(p: Base & { defaultValue?: string; rows?: number; required?: boolean; placeholder?: string }) {
  const id = useFieldIds(p.name);
  return (
    <Wrap {...p} id={id}>
      <textarea {...a11y(id, p)} rows={p.rows ?? 4} defaultValue={p.defaultValue} required={p.required} placeholder={p.placeholder} className={cn(inputClass, "py-2.5")} />
    </Wrap>
  );
}

export function NumberField(p: Base & { defaultValue?: number | null; min?: number; max?: number; step?: number; required?: boolean }) {
  const id = useFieldIds(p.name);
  return (
    <Wrap {...p} id={id}>
      <input {...a11y(id, p)} type="number" inputMode={(p.step ?? 1) < 1 ? "decimal" : "numeric"} step={p.step ?? 1} min={p.min} max={p.max} defaultValue={p.defaultValue ?? ""} required={p.required} className={inputClass} />
    </Wrap>
  );
}

export function DateField(p: Base & { defaultValue?: string; required?: boolean }) {
  const id = useFieldIds(p.name);
  return (
    <Wrap {...p} id={id}>
      <input {...a11y(id, p)} type="date" defaultValue={p.defaultValue} required={p.required} className={inputClass} />
    </Wrap>
  );
}

export function DateTimeField(p: Base & { defaultValue?: string; required?: boolean }) {
  const id = useFieldIds(p.name);
  return (
    <Wrap {...p} id={id}>
      <input {...a11y(id, p)} type="datetime-local" defaultValue={p.defaultValue} required={p.required} className={inputClass} />
    </Wrap>
  );
}

/** With `clearable`, the placeholder can be chosen again to clear an optional choice. */
export function SelectField(p: Base & { options: { value: string; label: string }[]; defaultValue?: string; required?: boolean; placeholder?: string; clearable?: boolean }) {
  const id = useFieldIds(p.name);
  return (
    <Wrap {...p} id={id}>
      <select {...a11y(id, p)} defaultValue={p.defaultValue ?? ""} required={p.required} className={inputClass}>
        <option value="" disabled={!p.clearable}>{p.placeholder ?? "Choose…"}</option>
        {p.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </Wrap>
  );
}

export function CheckboxField({ name, label, defaultChecked, hint }: { name: string; label: string; defaultChecked?: boolean; hint?: string }) {
  const hintId = `${useFieldIds(name)}-hint`;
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

export function CheckboxGroup({ name, legend, options, defaultValues = [], error }: { name: string; legend: string; options: { value: string; label: string; hint?: string }[]; defaultValues?: string[]; error?: string }) {
  const errorId = `${useFieldIds(name)}-error`;
  return (
    <fieldset aria-describedby={error ? errorId : undefined}>
      <legend className="text-sm font-semibold text-navy-900">{legend}</legend>
      {options.length === 0 ? (
        <p className="mt-1.5 text-sm text-slate-600">Nothing to choose yet.</p>
      ) : (
        <div className="@container"><div className="mt-1.5 grid gap-x-4 @md:grid-cols-2">
          {options.map((o) => (
            <label key={o.value} className="flex min-h-11 items-center gap-3 text-sm text-navy-900">
              <input type="checkbox" name={name} value={o.value} defaultChecked={defaultValues.includes(o.value)} className="h-5 w-5 shrink-0 accent-navy-900" />
              {o.hint ? <span>{o.label}<span className="block text-xs text-slate-600">{o.hint}</span></span> : o.label}
            </label>
          ))}
        </div></div>
      )}
      {error && <p id={errorId} className="mt-1 text-sm text-red-700">{error}</p>}
    </fieldset>
  );
}
