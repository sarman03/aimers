"use client";

import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, type ReactNode } from "react";

/** The side panel (full screen on phones). Closing it goes to `closeHref`: the same calendar without the open item. */
export function PanelDialog({ title, closeHref, children }: { title: string; closeHref: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  // Layout effect: Next hides a page it keeps, and the open dialog must go with it.
  useLayoutEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => d?.close();
  }, []);
  const close = () => router.push(closeHref, { scroll: false });
  return (
    <dialog
      ref={ref}
      aria-labelledby="calendar-panel-title"
      onCancel={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); close(); } }}
      onClick={(e) => { if (e.target === e.currentTarget) close(); }}
      className="fixed inset-y-0 left-auto right-0 m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto bg-white p-0 text-navy-900 shadow-2xl backdrop:bg-night/40 sm:w-[28rem]"
    >
      <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-navy-100 bg-white px-5 py-4">
        <h2 id="calendar-panel-title" className="min-w-0 pt-1.5 text-xl font-bold [overflow-wrap:anywhere]">{title}</h2>
        <button type="button" onClick={close} aria-label="Close" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-navy-50"><X aria-hidden className="h-5 w-5" /></button>
      </div>
      <div className="p-5">{children}</div>
    </dialog>
  );
}
