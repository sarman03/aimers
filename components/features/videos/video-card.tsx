"use client";

import { ArrowUpRight, Play, X } from "lucide-react";
import { useCallback, useId, useLayoutEffect, useRef, useState } from "react";
import type { FreeVideo } from "@/lib/content/types";
import { cn } from "@/lib/utils";

const thumb = (id: string, size: "hqdefault" | "maxresdefault") => `https://i.ytimg.com/vi/${id}/${size}.jpg`;

function Player({ video, onClose }: { video: FreeVideo; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  // Layout effect: Next hides a page it keeps, and the open dialog must go with it.
  useLayoutEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className="m-auto w-[min(60rem,calc(100vw-1.5rem),calc((100dvh-10rem)*16/9))] max-w-none overflow-hidden rounded-2xl bg-night p-0 text-white shadow-2xl backdrop:bg-night/80"
    >
      <div className="flex items-center justify-between gap-3 py-2 pl-4 pr-2">
        <h2 id={titleId} className="min-w-0 truncate font-display text-base font-bold text-white">{video.title}</h2>
        <button type="button" onClick={onClose} aria-label="Close video" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-white/10"><X aria-hidden className="h-5 w-5" /></button>
      </div>
      <iframe
        src={`https://www.youtube-nocookie.com/embed/${video.youtubeId}?autoplay=1&rel=0&playsinline=1`}
        title={video.title}
        allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        className="block aspect-video w-full bg-black"
      />
      <a href={video.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 px-4 text-sm font-semibold text-gold-200 hover:text-white">
        Watch on YouTube <ArrowUpRight aria-hidden className="h-4 w-4" /><span className="sr-only"> (opens in a new tab)</span>
      </a>
    </dialog>
  );
}

/**
 * A free video: YouTube's picture and our title. It plays in a dialog on this page, and nothing but the picture is
 * loaded from YouTube before that. `beside` puts the picture left of the title on wide screens.
 * It is a real link, so without JavaScript it opens on YouTube.
 */
export function VideoCard({ video, large, beside, showExam = true }: { video: FreeVideo; large?: boolean; beside?: boolean; showExam?: boolean }) {
  const [playing, setPlaying] = useState(false);
  const [sharp, setSharp] = useState(Boolean(large));
  // Older videos have no large picture: YouTube answers with a 120px grey one instead.
  const check = useCallback((img: HTMLImageElement | null) => { if (img?.complete && img.naturalWidth > 0 && img.naturalWidth <= 120) setSharp(false); }, []);
  const meta = [showExam && video.exam?.name, video.duration && `${video.duration} min`].filter(Boolean).join(" · ");
  return (
    <>
      <a
        href={video.url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Play video: ${video.title}${meta ? `, ${meta}` : ""}`}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey) return;
          e.preventDefault();
          setPlaying(true);
        }}
        className={cn("group flex flex-col overflow-hidden rounded-[20px] border border-navy-100 bg-white transition duration-300 hover:-translate-y-0.5 hover:border-gold-300 hover:shadow-[0_20px_40px_-24px_rgb(11_31_58/0.35)]", beside ? "h-full lg:h-auto lg:flex-row" : !large && "h-full")}
      >
        <span className={cn("relative block aspect-video w-full overflow-hidden bg-navy-900", beside && "lg:my-3 lg:ml-3 lg:w-[46%] lg:shrink-0 lg:self-center lg:rounded-xl")}>
          {/* eslint-disable-next-line @next/next/no-img-element -- YouTube already serves it small and cached */}
          <img ref={check} onLoad={(e) => check(e.currentTarget)} src={thumb(video.youtubeId, sharp ? "maxresdefault" : "hqdefault")} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" />
          <span className="absolute inset-0 flex items-center justify-center">
            <span className={cn("flex items-center justify-center rounded-full bg-night/80 text-gold-200 ring-1 ring-white/25 transition group-hover:bg-gold-400 group-hover:text-night", large ? "h-16 w-16" : "h-12 w-12")}>
              <Play aria-hidden className={cn("translate-x-px fill-current", large ? "h-7 w-7" : "h-5 w-5")} />
            </span>
          </span>
          {video.duration && <span className="absolute bottom-2 right-2 rounded-md bg-night/85 px-1.5 py-0.5 text-xs font-semibold tabular-nums text-white">{video.duration}</span>}
        </span>
        <span className={cn("block p-4", large && "sm:p-6")}>
          {showExam && video.exam && <span className="block text-[13px] font-semibold text-emerald-700">{video.exam.name}</span>}
          <span className={cn("block font-display font-bold leading-snug text-navy-900", large ? "text-xl sm:text-2xl" : "text-[17px]")}>{video.title}</span>
          {video.description && <span className={cn("mt-1 block leading-relaxed text-slate-600", large ? "text-[15px]" : "text-sm")}>{video.description}</span>}
        </span>
      </a>
      {playing && <Player video={video} onClose={() => setPlaying(false)} />}
    </>
  );
}
