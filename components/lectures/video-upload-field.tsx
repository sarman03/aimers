"use client";

import { Film } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { toast } from "@/components/ui/toast";
import { UploadProgress } from "@/components/ui/upload-progress";
import { formatDuration } from "@/lib/lectures/labels";
import { formatFileSize } from "@/lib/materials/labels";
import { CONTENT_TYPES, UPLOAD_RULES, acceptFor, uploadExt, uploadProblem } from "@/lib/storage/formats";

type Upload =
  | { phase: "idle" }
  | { phase: "uploading"; name: string; size: number; loaded: number; elapsedMs: number }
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
    toast(message, "error");
    onBusyChange(false);
    if (input.current) input.current.value = "";
  };

  async function start(file: File) {
    const problem = uploadProblem("lecture", file);
    if (problem) return fail(problem);
    const type = CONTENT_TYPES[uploadExt("lecture", file.name)!];
    onBusyChange(true);
    setUp({ phase: "uploading", name: file.name, size: file.size, loaded: 0, elapsedMs: 0 });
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
    const startedAt = Date.now();
    req.upload.onprogress = (e) => {
      if (e.lengthComputable) setUp({ phase: "uploading", name: file.name, size: file.size, loaded: e.loaded, elapsedMs: Date.now() - startedAt });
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
        accept={acceptFor("lecture")}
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
        {UPLOAD_RULES.lecture.allowed} MP4 (H.264) is best. An hour at 720p is usually 300 to 600 MB. Stored privately; only students with access can play it.
      </p>
      {up.phase === "uploading" && (
        <UploadProgress name={up.name} loaded={up.loaded} total={up.size} elapsedMs={up.elapsedMs} onCancel={() => xhr.current?.abort()} />
      )}
      {(up.phase === "uploading" || up.phase === "done") && /\.mov$/i.test(up.name) && (
        <p className="mt-2 rounded-lg bg-gold-50 p-3 text-sm text-navy-900">
          Some MOV files, such as iPhone &ldquo;High Efficiency&rdquo; recordings, don&rsquo;t play on every device. After saving, check that it plays, or convert it to MP4 (H.264).
        </p>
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
