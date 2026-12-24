"use client";

import { CheckCircle2, TriangleAlert, X } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { flashMessage } from "@/lib/ui/flash-messages";
import { cn } from "@/lib/utils";

type Tone = "success" | "error";
type Toast = { id: number; text: string; tone: Tone };

const SHOW_MS = 6000;
/** Problems take longer to read, and say what to do. */
const SHOW_ERROR_MS = 12_000;
let toasts: Toast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const EMPTY: Toast[] = [];

export function dismissToast(id: number): void {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

/** Shows a short message in the corner for a few seconds. The same text shown twice in a row is not repeated. */
export function toast(text: string, tone: Tone = "success"): void {
  toasts = [...toasts.filter((t) => t.text !== text), { id: nextId++, text, tone }].slice(-3);
  emit();
}

function ToastItem({ t }: { t: Toast }) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const start = () => { timer.current = setTimeout(() => dismissToast(t.id), t.tone === "error" ? SHOW_ERROR_MS : SHOW_MS); };
  const stop = () => clearTimeout(timer.current);
  useEffect(() => {
    start();
    return stop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t.id]);
  const Icon = t.tone === "error" ? TriangleAlert : CheckCircle2;
  return (
    <li
      onMouseEnter={stop}
      onMouseLeave={start}
      className={cn(
        "pointer-events-auto flex w-full items-start gap-3 rounded-xl border bg-white p-4 text-sm font-medium shadow-lg shadow-navy-950/10 motion-safe:animate-fade-up",
        t.tone === "error" ? "border-red-200 text-red-800" : "border-emerald-200 text-navy-900",
      )}
    >
      <Icon className={cn("mt-0.5 h-5 w-5 shrink-0", t.tone === "error" ? "text-red-600" : "text-emerald-600")} aria-hidden />
      <p className="min-w-0 flex-1">{t.text}</p>
      <button type="button" onClick={() => dismissToast(t.id)} aria-label="Dismiss message" className="-m-2 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-navy-50 hover:text-navy-900">
        <X className="h-4 w-4" aria-hidden />
      </button>
    </li>
  );
}

/** Where toasts appear: bottom right on wide screens, bottom of the screen on phones. Mounted once in the root layout. */
export function Toaster() {
  const list = useSyncExternalStore(subscribe, () => toasts, () => EMPTY);
  return (
    <ol role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-0 z-[90] flex flex-col items-end gap-2 p-4 sm:bottom-4 sm:left-auto sm:right-4 sm:w-96 sm:p-0">
      {list.map((t) => <ToastItem key={t.id} t={t} />)}
    </ol>
  );
}

/**
 * After a redirect such as ?done=saved, shows that message as a toast and takes ?done off the address, so a reload
 * doesn't show it again and the next save (to the same address) shows it afresh.
 */
export function FlashToasts() {
  const params = useSearchParams();
  const pathname = usePathname();
  const done = params.get("done");
  const n = params.get("n");
  useEffect(() => {
    if (!done) return;
    const text = flashMessage(done, n);
    if (text) toast(text);
    const url = new URL(window.location.href);
    url.searchParams.delete("done");
    url.searchParams.delete("n");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }, [done, n, pathname]);
  return null;
}
