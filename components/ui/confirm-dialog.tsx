"use client";

import { TriangleAlert } from "lucide-react";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

export type ConfirmOptions = {
  /** The question, e.g. "Publish this test?". */
  title: string;
  /** What happens if they go ahead. */
  body?: string;
  /** The go-ahead button, e.g. "Publish". */
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "default" | "danger";
};

type Pending = ConfirmOptions & { resolve: (ok: boolean) => void };
let current: Pending | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/**
 * "Publish this test? Its questions are copied…" becomes the title "Publish this test?" and the rest as the body.
 * Text without a question mark is the body under "Are you sure?".
 */
export function splitConfirmText(text: string): Pick<ConfirmOptions, "title" | "body"> {
  const q = text.indexOf("?");
  if (q < 0) return { title: "Are you sure?", body: text };
  const body = text.slice(q + 1).trim();
  return { title: text.slice(0, q + 1), body: body || undefined };
}

/** Asks in a dialog on the page (not the browser's own pop-up). Resolves true if they confirm. */
export function askConfirm(opts: ConfirmOptions | string): Promise<boolean> {
  const o = typeof opts === "string" ? splitConfirmText(opts) : opts;
  current?.resolve(false);
  return new Promise((resolve) => {
    current = { ...o, resolve };
    emit();
  });
}

function settle(ok: boolean) {
  const p = current;
  current = null;
  emit();
  p?.resolve(ok);
}

/** The one dialog every confirmation uses. Mounted once in the root layout. */
export function ConfirmHost() {
  const ask = useSyncExternalStore(subscribe, () => current, () => null);
  const ref = useRef<HTMLDialogElement>(null);
  const okRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (ask && !d.open) {
      d.showModal();
      // Danger: start on Cancel, so Enter doesn't delete by accident.
      if (ask.tone !== "danger") okRef.current?.focus();
    }
    if (!ask && d.open) d.close();
  }, [ask]);
  const danger = ask?.tone === "danger";
  return (
    <dialog
      ref={ref}
      aria-labelledby="confirm-title"
      aria-describedby={ask?.body ? "confirm-body" : undefined}
      onCancel={(e) => { e.preventDefault(); settle(false); }}
      onClick={(e) => { if (e.target === e.currentTarget) settle(false); }}
      className="m-auto w-[min(28rem,calc(100%-2rem))] rounded-2xl p-0 shadow-xl backdrop:bg-navy-950/50"
    >
      {ask && (
        <div className="p-6">
          <div className="flex items-start gap-3">
            {danger && (
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600">
                <TriangleAlert className="h-5 w-5" aria-hidden />
              </span>
            )}
            <div className="min-w-0">
              <h2 id="confirm-title" className="text-lg font-extrabold text-navy-900">{ask.title}</h2>
              {ask.body && <p id="confirm-body" className="mt-2 text-sm text-slate-600">{ask.body}</p>}
            </div>
          </div>
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <button type="button" onClick={() => settle(false)} className="inline-flex min-h-11 items-center rounded-lg border border-navy-200 px-4 text-sm font-semibold text-navy-900 hover:bg-navy-50">
              {ask.cancelLabel ?? "Cancel"}
            </button>
            <button
              ref={okRef}
              type="button"
              onClick={() => settle(true)}
              className={cn(
                "inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-bold",
                danger ? "bg-red-600 text-white hover:bg-red-700" : "bg-navy-900 text-white hover:bg-navy-800",
              )}
            >
              {ask.confirmLabel ?? "Continue"}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
