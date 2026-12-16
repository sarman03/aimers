"use client";

import type { ReactNode } from "react";
import { useAdminAction } from "@/components/admin/use-admin-action";
import type { AdminFormState } from "@/lib/admin/form-data";
import { cn } from "@/lib/utils";

/** A one-button form with hidden fields and an optional confirm step. Shows the server's message beside it. */
export function ActionButton({ action, fields, confirmText, children, tone = "default" }: {
  action: (prev: AdminFormState, fd: FormData) => Promise<AdminFormState>;
  fields: Record<string, string>;
  confirmText?: string;
  children: ReactNode;
  tone?: "default" | "danger";
}) {
  const { state, pending, formProps } = useAdminAction(action);
  return (
    <form
      {...formProps}
      onSubmit={(e) => {
        if (confirmText && !window.confirm(confirmText)) return e.preventDefault();
        formProps.onSubmit(e);
      }}
      className="inline-flex flex-col items-start gap-1"
    >
      {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <button
        type="submit"
        disabled={pending}
        className={cn(
          "inline-flex min-h-11 items-center rounded-lg border px-3 text-sm font-semibold disabled:opacity-60",
          tone === "danger" ? "border-red-200 text-red-700 hover:bg-red-50" : "border-navy-200 text-navy-900 hover:bg-navy-50",
        )}
      >
        {pending ? "Working…" : children}
      </button>
      {state.error && <p role="alert" className="max-w-xs text-sm text-red-700">{state.error}</p>}
      {state.message && <p role="status" className="max-w-xs text-sm text-emerald-800">{state.message}</p>}
    </form>
  );
}
