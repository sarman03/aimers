"use client";

import { ImagePlus, Trash2 } from "lucide-react";
import { useId, useRef, useState } from "react";
import { toast } from "@/components/ui/toast";
import { IMAGE_TYPES, imageProblem } from "@/lib/storage/formats";

/**
 * Uploads an image as soon as it is chosen (POST /api/uploads/image) and keeps only its URL in a hidden field, so a
 * question with several images never sends them all in one request.
 */
/** "Option A image" → "option A image": only the first letter is lowered, so option letters stay capitals. */
const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export function QuestionImageField({ name, label, value, onChange }: { name: string; label: string; value: string | null; onChange: (url: string | null) => void }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fail = (message: string) => {
    setError(message);
    toast(message, "error");
    if (input.current) input.current.value = "";
  };

  async function upload(file: File) {
    setError(null);
    const problem = imageProblem(file);
    if (problem) return fail(problem);
    setBusy(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/uploads/image", { method: "POST", body });
      const json = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !json.url) fail(json.error ?? "The image didn't upload. Try again.");
      else onChange(json.url);
    } catch {
      fail("Couldn't reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <input type="hidden" name={name} value={value ?? ""} />
      {value && (
        // eslint-disable-next-line @next/next/no-img-element -- uploaded question images are served as-is from /media
        <img src={value} alt={`${label} (preview)`} className="max-h-24 max-w-48 rounded-lg border border-navy-100 bg-white object-contain" />
      )}
      <input
        ref={input}
        id={id}
        type="file"
        accept={IMAGE_TYPES.join(",")}
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void upload(f);
        }}
      />
      <label htmlFor={id} className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-navy-800 hover:bg-navy-50 has-[:focus-visible]:outline-2">
        <ImagePlus className="h-4 w-4" aria-hidden /> {busy ? "Uploading…" : value ? `Replace ${lowerFirst(label)}` : `Add ${lowerFirst(label)}`}
      </label>
      {value && !busy && (
        <button type="button" onClick={() => onChange(null)} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-red-700 hover:bg-red-50">
          <Trash2 className="h-4 w-4" aria-hidden /> Remove<span className="sr-only"> {lowerFirst(label)}</span>
        </button>
      )}
      {error && <p role="alert" className="w-full text-sm text-red-700">{error}</p>}
    </div>
  );
}
