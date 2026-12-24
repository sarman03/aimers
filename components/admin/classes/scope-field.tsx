import type { SeriesInfo } from "@/lib/classes/series";

/** For a class in a repeating set: change only this class, or this and all later ones. Nothing for other classes. */
export function ScopeField({ series, note, className }: { series?: SeriesInfo | null; note?: string; className?: string }) {
  if (!series || series.later === 0) return null;
  const later = series.later === 1 ? "This and the 1 later class" : `This and all ${series.later} later classes`;
  return (
    <fieldset className={className}>
      <legend className="text-sm font-semibold text-navy-900">Which classes?</legend>
      {[["one", "Only this class"], ["later", later]].map(([value, label]) => (
        <label key={value} className="flex min-h-11 items-center gap-3 text-sm text-navy-900">
          <input type="radio" name="scope" value={value} defaultChecked={value === "one"} className="h-5 w-5 accent-navy-900" /> {label}
        </label>
      ))}
      {note && <p className="text-xs text-slate-600">{note}</p>}
    </fieldset>
  );
}
