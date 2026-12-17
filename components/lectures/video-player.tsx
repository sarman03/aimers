"use client";

import { RotateCcw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatClock } from "@/lib/lectures/labels";
import { cn } from "@/lib/utils";

const SPEEDS = [1, 1.25, 1.5, 1.75, 2];
const SAVE_EVERY_MS = 60_000;
/** Spots the watermark moves between, so it can't simply be cropped out. */
const SPOTS = ["left-[6%] top-[8%]", "right-[6%] top-[30%]", "left-[30%] bottom-[18%]", "right-[10%] bottom-[8%]", "left-[8%] top-[55%]"];

type Status = { kind: "loading" } | { kind: "ready" } | { kind: "error"; message: string };
type PlayLink = { url: string } | { error: string };

async function fetchPlayLink(lectureId: string): Promise<PlayLink> {
  try {
    const res = await fetch(`/api/lectures/${lectureId}/play`, { cache: "no-store" });
    const data = (await res.json()) as { url?: string; error?: string };
    return res.ok && data.url ? { url: data.url } : { error: data.error ?? "This lecture can't be played right now." };
  } catch {
    return { error: "Couldn't reach the server. Check your connection and try again." };
  }
}

/**
 * Plays a recorded lecture from a short-lived signed link (fetched from the server after an access check, and
 * fetched again if it expires mid-lecture). For students it resumes where they stopped and saves their place
 * about once a minute, on pause, at the end and when they leave.
 */
export function VideoPlayer({ lectureId, title, startAt = 0, track, watermark }: {
  lectureId: string; title: string; startAt?: number; track: boolean; watermark?: string;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState<Status>({ kind: "loading" });
  const [speed, setSpeed] = useState(1);
  const [resumedAt, setResumedAt] = useState<number | null>(null);
  const [spot, setSpot] = useState(0);
  const lastRefetch = useRef(0);
  const resumeTo = useRef<{ time: number; play: boolean } | null>(startAt > 10 ? { time: startAt, play: false } : null);
  const lastSaved = useRef(0);

  const apply = (link: PlayLink) => {
    if ("error" in link) setStatus({ kind: "error", message: link.error });
    else if (video.current) video.current.src = link.url;
  };
  const load = () => void fetchPlayLink(lectureId).then(apply);

  useEffect(() => {
    let live = true;
    void fetchPlayLink(lectureId).then((link) => {
      if (!live) return;
      if ("error" in link) setStatus({ kind: "error", message: link.error });
      else if (video.current) video.current.src = link.url;
    });
    return () => {
      live = false;
    };
  }, [lectureId]);

  const save = useCallback((ended = false, beacon = false) => {
    const v = video.current;
    if (!track || !v || !Number.isFinite(v.currentTime) || v.currentTime < 1) return;
    lastSaved.current = Date.now();
    const body = JSON.stringify({ positionSec: v.currentTime, durationSec: Number.isFinite(v.duration) ? v.duration : null, ended });
    const url = `/api/lectures/${lectureId}/progress`;
    if (beacon && navigator.sendBeacon) navigator.sendBeacon(url, new Blob([body], { type: "text/plain" }));
    else void fetch(url, { method: "POST", body, keepalive: true }).catch(() => {});
  }, [lectureId, track]);

  // Save while playing, and when the page is hidden or closed.
  useEffect(() => {
    const tick = setInterval(() => {
      const v = video.current;
      if (v && !v.paused && Date.now() - lastSaved.current >= SAVE_EVERY_MS) save();
    }, 5000);
    const hide = () => document.visibilityState === "hidden" && save(false, true);
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", hide);
    return () => {
      clearInterval(tick);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", hide);
    };
  }, [save]);

  useEffect(() => {
    if (!watermark) return;
    const t = setInterval(() => setSpot((s) => (s + 1) % SPOTS.length), 20_000);
    return () => clearInterval(t);
  }, [watermark]);

  const onLoaded = () => {
    const v = video.current!;
    v.playbackRate = speed;
    setStatus({ kind: "ready" });
    const r = resumeTo.current;
    resumeTo.current = null;
    if (r && (!Number.isFinite(v.duration) || r.time < v.duration * 0.95)) {
      v.currentTime = r.time;
      if (r.play) void v.play().catch(() => {});
      else setResumedAt(r.time);
    }
  };

  // An expired link or a dropped connection: get a fresh link (at most every 20 s) and carry on from the same spot.
  const onError = () => {
    const v = video.current;
    if (!v) return;
    if (Date.now() - lastRefetch.current < 20_000) {
      setStatus({ kind: "error", message: "The video stopped loading. Check your connection, then try again." });
      return;
    }
    lastRefetch.current = Date.now();
    resumeTo.current = { time: v.currentTime || resumeTo.current?.time || 0, play: !v.paused || v.currentTime > 0 };
    setStatus({ kind: "loading" });
    load();
  };

  const chooseSpeed = (s: number) => {
    setSpeed(s);
    if (video.current) video.current.playbackRate = s;
  };

  return (
    <div>
      <div className="relative overflow-hidden rounded-[20px] bg-night">
        <video
          ref={video}
          className="aspect-video w-full bg-night"
          controls
          playsInline
          preload="metadata"
          controlsList="nodownload noremoteplayback"
          onContextMenu={(e) => e.preventDefault()}
          onLoadedMetadata={onLoaded}
          onError={onError}
          onPause={() => save()}
          onEnded={() => save(true)}
          onPlay={() => setResumedAt(null)}
          aria-label={title}
        />
        {watermark && status.kind === "ready" && (
          <span aria-hidden className={cn("pointer-events-none absolute select-none text-xs font-semibold text-white/25 transition-all duration-1000 sm:text-sm", SPOTS[spot])}>
            {watermark}
          </span>
        )}
        {status.kind !== "ready" && (
          <div className="absolute inset-0 grid place-items-center p-6 text-center">
            {status.kind === "loading" ? (
              <p role="status" className="text-sm font-semibold text-white/80">Loading the lecture…</p>
            ) : (
              <div role="alert" className="max-w-sm">
                <p className="text-sm font-semibold text-white">{status.message}</p>
                <button
                  type="button"
                  onClick={() => { lastRefetch.current = 0; setStatus({ kind: "loading" }); load(); }}
                  className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-white/10 px-4 text-sm font-semibold text-white ring-1 ring-inset ring-white/25 hover:bg-white/15"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden /> Try again
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Playback speed" className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-sm text-slate-600">Speed</span>
          {SPEEDS.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={speed === s}
              onClick={() => chooseSpeed(s)}
              className={cn(
                "inline-flex min-h-10 min-w-12 items-center justify-center rounded-xl border px-2.5 text-sm font-semibold tabular-nums",
                speed === s ? "border-navy-900 bg-navy-900 text-white" : "border-navy-200 bg-white text-navy-900 hover:bg-navy-50",
              )}
            >
              {s}×
            </button>
          ))}
        </div>
        {resumedAt !== null && (
          <p className="text-sm text-slate-700">
            Picking up at {formatClock(resumedAt)}.{" "}
            <button
              type="button"
              onClick={() => { if (video.current) video.current.currentTime = 0; setResumedAt(null); }}
              className="inline-flex min-h-10 items-center font-semibold text-navy-800 underline underline-offset-4"
            >
              Start from the beginning
            </button>
          </p>
        )}
      </div>
    </div>
  );
}
