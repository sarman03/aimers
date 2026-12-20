"use client";

import { FileText, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { formatFileSize } from "@/lib/materials/labels";

const MAX = 50 * 1024 * 1024;

type Upload =
  | { phase: "idle" }
  | { phase: "uploading"; name: string; size: number; percent: number }
  | { phase: "done"; name: string; size: number; key: string }
  | { phase: "error"; message: string };

/**
 * Sends the chosen PDF straight to storage: asks the server for a short-lived upload link, then PUTs the file to it
 * with a progress bar. The form then submits only the storage key, which the server checks before saving.
 */
export function UploadField({ current, error, onBusyChange }: { current?: { name: string; size: number }; error?: string; onBusyChange: (busy: boolean) => void }) {
  const id = useId();
  const [up, setUp] = useState<Upload>({ phase: "idle" });
  const xhr = useRef<XMLHttpRequest | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const fail = (message: string) => {
    setUp({ phase: "error", message });
    onBusyChange(false);
    if (input.current) input.current.value = "";
  };

  async function start(file: File) {
    if (file.type !== "application/pdf" || !/\.pdf$/i.test(file.name)) return fail("Only PDF files can be uploaded.");
    if (file.size > MAX) return fail("PDFs must be 50 MB or smaller.");
    if (file.size === 0) return fail("This file is empty.");
    onBusyChange(true);
    setUp({ phase: "uploading", name: file.name, size: file.size, percent: 0 });
    let presign: { key?: string; url?: string; error?: string };
    try {
      const res = await fetch("/api/uploads/presign", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ fileName: file.name, size: file.size, contentType: file.type }),
      });
      presign = await res.json();
      if (!res.ok || !presign.key || !presign.url) return fail(presign.error ?? "Couldn't start the upload. Try again.");
    } catch {
      return fail("Couldn't reach the server. Check your connection and try again.");
    }
    const { key, url } = presign;
    const req = new XMLHttpRequest();
    xhr.current = req;
    req.open("PUT", url);
    req.setRequestHeader("content-type", "application/pdf");
    req.upload.onprogress = (e) => {
      if (e.lengthComputable) setUp({ phase: "uploading", name: file.name, size: file.size, percent: Math.round((e.loaded / e.total) * 100) });
    };
    req.onload = () => {
      xhr.current = null;
      if (req.status >= 200 && req.status < 300) {
        setUp({ phase: "done", name: file.name, size: file.size, key });
        onBusyChange(false);
      } else fail("The upload didn't finish. Try again.");
    };
    req.onerror = () => {
      xhr.current = null;
      fail("The upload didn't finish. Check your connection and try again.");
    };
    req.onabort = () => {
      xhr.current = null;
      setUp({ phase: "idle" });
      onBusyChange(false);
      if (input.current) input.current.value = "";
    };
    req.send(file);
  }

  // A file chosen before the page had finished loading fired no change event here: start it now.
  useEffect(() => {
    const file = input.current?.files?.[0];
    if (file) void start(file);
    // Only once, when the field first appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const message = up.phase === "error" ? up.message : error;
  const describedBy = [`${id}-hint`, message ? `${id}-error` : ""].filter(Boolean).join(" ");
  return (
    <div>
      <label htmlFor={id} className="text-sm font-semibold text-navy-900">{current ? "Replace file (optional)" : "PDF file"}</label>
      {current && up.phase !== "done" && (
        <p className="mt-1 flex items-center gap-2 text-sm text-slate-700">
          <FileText className="h-4 w-4 shrink-0 text-navy-700" aria-hidden /> Current: <span className="[overflow-wrap:anywhere]">{current.name}</span> ({formatFileSize(current.size)})
        </p>
      )}
      <input
        ref={input}
        id={id}
        type="file"
        accept="application/pdf,.pdf"
        disabled={up.phase === "uploading"}
        aria-describedby={describedBy}
        aria-invalid={message ? true : undefined}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void start(f);
        }}
        className="mt-1.5 block w-full rounded-lg border border-navy-200 bg-white text-sm text-navy-900 file:mr-3 file:min-h-11 file:cursor-pointer file:border-0 file:bg-navy-900 file:px-4 file:font-semibold file:text-white hover:file:bg-navy-800 disabled:opacity-60"
      />
      <p id={`${id}-hint`} className="mt-1 text-xs text-slate-600">PDF only, up to 50 MB. The file is stored privately; students get a link that works for 5 minutes.</p>
      {up.phase === "uploading" && (
        <div className="mt-3 flex items-center gap-3">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-navy-100">
            <div className="h-full rounded-full bg-gold-500 transition-[width]" style={{ width: `${up.percent}%` }} />
          </div>
          <span role="status" className="w-28 text-sm text-navy-900">Uploading {up.percent}%</span>
          <button type="button" onClick={() => xhr.current?.abort()} className="inline-flex min-h-11 items-center gap-1 rounded-lg px-3 text-sm font-semibold text-navy-900 hover:bg-navy-50">
            <X className="h-4 w-4" aria-hidden /> Cancel
          </button>
        </div>
      )}
      {up.phase === "done" && (
        <>
          <input type="hidden" name="fileKey" value={up.key} />
          <p role="status" className="mt-2 text-sm font-medium text-emerald-800">Uploaded {up.name} ({formatFileSize(up.size)}). Save to finish.</p>
        </>
      )}
      {message && <p id={`${id}-error`} role={up.phase === "error" ? "alert" : undefined} className="mt-1 text-sm text-red-700">{message}</p>}
    </div>
  );
}
