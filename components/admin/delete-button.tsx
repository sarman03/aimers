"use client";

import { Trash2 } from "lucide-react";
import { useAdminAction } from "./use-admin-action";
import type { AdminFormState } from "@/lib/admin/form-data";

export function DeleteButton({ action, id, confirmText, label = "Delete", fields = {} }: {
  action: (prev: AdminFormState, fd: FormData) => Promise<AdminFormState>;
  id: string;
  confirmText: string;
  label?: string;
  fields?: Record<string, string>;
}) {
  const { state, pending, formProps } = useAdminAction(action);
  return (
    <form
      {...formProps}
      onSubmit={(e) => {
        if (!window.confirm(confirmText)) {
          e.preventDefault();
          return;
        }
        formProps.onSubmit(e);
      }}
      className="inline-flex flex-col items-start gap-1"
    >
      <input type="hidden" name="id" value={id} />
      {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <button type="submit" disabled={pending} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60">
        <Trash2 className="h-4 w-4" aria-hidden /> {pending ? "Deleting…" : label}
      </button>
      {state.error && <p role="alert" className="max-w-xs text-sm text-red-700">{state.error}</p>}
    </form>
  );
}
