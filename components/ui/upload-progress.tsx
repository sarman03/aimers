import { X } from "lucide-react";
import { formatFileSize } from "@/lib/materials/labels";

/** "about 3 min left"; empty until there is enough to go on. */
export function timeLeft(loaded: number, total: number, elapsedMs: number): string {
  if (elapsedMs < 2000 || loaded <= 0 || loaded >= total) return "";
  const sec = ((total - loaded) * elapsedMs) / loaded / 1000;
  if (sec < 60) return "less than a minute left";
  const min = Math.round(sec / 60);
  if (min < 60) return `about ${min} min left`;
  const rest = min % 60;
  return `about ${Math.floor(min / 60)} h${rest ? ` ${rest} min` : ""} left`;
}

/** The progress of a file on its way to storage: bar, percentage, amount sent, time left and Cancel. */
export function UploadProgress({ name, loaded, total, elapsedMs, onCancel }: {
  name: string; loaded: number; total: number; elapsedMs: number; onCancel: () => void;
}) {
  // Rounded down, so 100% means everything has been sent.
  const percent = total > 0 ? Math.min(100, Math.floor((loaded / total) * 100)) : 0;
  const detail = loaded === 0 ? "Starting…" : percent === 100 ? "Finishing…" : [`${formatFileSize(loaded)} of ${formatFileSize(total)}`, timeLeft(loaded, total, elapsedMs)].filter(Boolean).join(", ");
  return (
    <div className="mt-3 rounded-xl border border-navy-100 bg-navy-50 p-4">
      <div className="flex items-start justify-between gap-3 text-sm font-semibold text-navy-900">
        <span className="min-w-0 [overflow-wrap:anywhere]">Uploading {name}</span>
        <span className="tabular-nums">{percent}%</span>
      </div>
      <div role="progressbar" aria-label={`Uploading ${name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="mt-2 h-3 overflow-hidden rounded-full bg-navy-100">
        <div className="h-full rounded-full bg-gold-500 transition-[width]" style={{ width: `${percent}%` }} />
      </div>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3">
        <p className="text-sm tabular-nums text-slate-700">{detail} <span className="block text-xs text-slate-600">Keep this page open. You can fill in the details below.</span></p>
        <button type="button" onClick={onCancel} className="inline-flex min-h-11 items-center gap-1 rounded-lg px-3 text-sm font-semibold text-navy-900 hover:bg-navy-100">
          <X className="h-4 w-4" aria-hidden /> Cancel
        </button>
      </div>
    </div>
  );
}
