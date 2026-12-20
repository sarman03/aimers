import type { PendingChange } from "@/lib/account/teacher-profile";

const text = (field: string, v: string | null) => (v ? v : <span className="italic text-slate-500">empty</span>);

/** Before → after, one row per changed field. Photos show as pictures. */
export function ProfileChanges({ changes }: { changes: PendingChange }) {
  return (
    <dl className="grid gap-3">
      {changes.map((c) => (
        <div key={c.id} className="grid gap-1 rounded-xl bg-navy-50/60 p-3 text-sm sm:grid-cols-[10rem_minmax(0,1fr)_minmax(0,1fr)] sm:gap-3">
          <dt className="font-semibold text-navy-900">{c.label}</dt>
          {c.field === "photo" ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element -- stored photos, shown small */}
              <dd className="text-slate-600"><span className="sr-only">Now: </span>{c.before ? <img src={c.before} alt="Current photo" className="h-16 w-16 rounded-lg object-cover" /> : "No photo"}</dd>
              {/* eslint-disable-next-line @next/next/no-img-element -- stored photos, shown small */}
              <dd><span className="sr-only">Asked for: </span>{c.after ? <img src={c.after} alt="New photo" className="h-16 w-16 rounded-lg object-cover ring-2 ring-emerald-500" /> : "Remove the photo"}</dd>
            </>
          ) : (
            <>
              <dd className="whitespace-pre-line text-slate-600 line-through decoration-slate-400"><span className="sr-only">Now: </span>{text(c.field, c.before)}</dd>
              <dd className="whitespace-pre-line font-medium text-emerald-900"><span className="sr-only">Asked for: </span>{text(c.field, c.after)}</dd>
            </>
          )}
        </div>
      ))}
    </dl>
  );
}
