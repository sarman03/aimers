"use client";

import { Film, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { formatDuration } from "@/lib/lectures/labels";
import { formatFileSize } from "@/lib/materials/labels";

const MAX = 2 * 1024 * 1024 * 1024;
const TYPES: Record<string, string> = { mp4: "video/mp4", webm: "video/webm" };

type Upload =
  | { phase: "idle" }
  | { phase: "uploading"; name: string; size: number; loaded: number }
  | { phase: "done"; name: string; size: number; key: string }
  | { phase: "error"; message: string };

/** The video's length in seconds, read by the browser; null if it can't tell (the player fills it in later). */
function readDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    const done = (d: number | null) => {
      URL.revokeObjectURL(url);
      resolve(d);
    };
    v.preload = "metadata";
    v.onloadedmetadata = () => done(Number.isFinite(v.duration) && v.duration > 0 ? Math.round(v.duration) : null);
    v.onerror = () => done(null);
    setTimeout(() => done(null), 8000);
    v.src = url;
  });
}

/**
 * Sends the chosen video straight to private storage: asks the server for an upload link, then PUTs the file to it
 * with a progress bar. The form then submits only the storage key (and the length), which the server checks.
 */
export function VideoUploadField({ current, error, onBusyChange }: {
  current?: { name: string; size: number; durationSec: number | null }; error?: string; onBusyChange: (busy: boolean) => void;
}) {
  const id = useId();
  const [up, setUp] = useState<Upload>({ phase: "idle" });
  const [duration, setDuration] = useState<number | null>(null);
  const xhr = useRef<XMLHttpRequest | null>(null);
  const input = useRef<HTMLInputElement>(null);

  // Leaving the page cancels the upload: ask first.
  useEffect(() => {
    if (up.phase !== "uploading") return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [up.phase]);

  const fail = (message: string) => {
    setUp({ phase: "error", message });
    onBusyChange(false);
    if (input.current) input.current.value = "";
  };

  async function start(file: File) {
    const ext = file.name.toLowerCase().split(".").pop() ?? "";
    const type = TYPES[ext];
    if (!type || (file.type && file.type !== type)) return fail("Only MP4 or WebM videos can be uploaded. Save or convert the recording as MP4.");
    if (file.size > MAX) return fail("Videos must be 2 GB or smaller. Record at 720p, or split long lectures into parts.");
    if (file.size === 0) return fail("This file is empty.");
    onBusyChange(true);
    setUp({ phase: "uploading", name: file.name, size: file.size, loaded: 0 });
    setDuration(await readDuration(file));
    let presign: { key?: string; url?: string; error?: string };
    try {
      const res = await fetch("/api/uploads/presign", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ fileName: file.name, size: file.size, contentType: type, purpose: "lecture" }),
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
    req.setRequestHeader("content-type", type);
    req.upload.onprogress = (e) => {
      if (e.lengthComputable) setUp({ phase: "uploading", name: file.name, size: file.size, loaded: e.loaded });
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
  const percent = up.phase === "uploading" ? Math.round((up.loaded / up.size) * 100) : 0;
  return (
    <div>
      <label htmlFor={id} className="text-sm font-semibold text-navy-900">{current ? "Replace video (optional)" : "Video file"}</label>
      {current && up.phase !== "done" && (
        <p className="mt-1 flex items-center gap-2 text-sm text-slate-700">
          <Film className="h-4 w-4 shrink-0 text-navy-700" aria-hidden /> Current: <span className="[overflow-wrap:anywhere]">{current.name}</span>
          ({[formatFileSize(current.size), formatDuration(current.durationSec)].filter(Boolean).join(", ")})
        </p>
      )}
      <input
        ref={input}
        id={id}
        type="file"
        accept="video/mp4,video/webm,.mp4,.webm"
        disabled={up.phase === "uploading"}
        aria-describedby={describedBy}
        aria-invalid={message ? true : undefined}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void start(f);
        }}
        className="mt-1.5 block w-full rounded-lg border border-navy-200 bg-white text-sm text-navy-900 file:mr-3 file:min-h-11 file:cursor-pointer file:border-0 file:bg-navy-900 file:px-4 file:font-semibold file:text-white hover:file:bg-navy-800 disabled:opacity-60"
      />
      <p id={`${id}-hint`} className="mt-1 text-xs text-slate-600">
        MP4 (best) or WebM, up to 2 GB. An hour at 720p is usually 300 to 600 MB. Stored privately; only students with access can play it.
      </p>
      {up.phase === "uploading" && (
        <div className="mt-3">
          <div className="flex items-center gap-3">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-navy-100">
              <div className="h-full rounded-full bg-gold-500 transition-[width]" style={{ width: `${percent}%` }} />
            </div>
            <button type="button" onClick={() => xhr.current?.abort()} className="inline-flex min-h-11 items-center gap-1 rounded-lg px-3 text-sm font-semibold text-navy-900 hover:bg-navy-50">
              <X className="h-4 w-4" aria-hidden /> Cancel
            </button>
          </div>
          <p role="status" className="mt-1 text-sm text-navy-900">
            Uploading {percent}% ({formatFileSize(up.loaded)} of {formatFileSize(up.size)}). Keep this page open.
          </p>
        </div>
      )}
      {up.phase === "done" && (
        <>
          <input type="hidden" name="videoKey" value={up.key} />
          {duration && <input type="hidden" name="durationSec" value={duration} />}
          <p role="status" className="mt-2 text-sm font-medium text-emerald-800">
            Uploaded {up.name} ({[formatFileSize(up.size), formatDuration(duration)].filter(Boolean).join(", ")}). Save to finish.
          </p>
        </>
      )}
      {message && <p id={`${id}-error`} role={up.phase === "error" ? "alert" : undefined} className="mt-1 text-sm text-red-700">{message}</p>}
    </div>
  );
}
