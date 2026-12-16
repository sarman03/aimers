import type { AdminFormState } from "@/lib/admin/form-data";

export function FormAlert({ state }: { state: AdminFormState }) {
  if (state.error) return <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-800">{state.error}</p>;
  if (state.message) return <p className="rounded-lg bg-emerald-50 p-3 text-sm font-medium text-emerald-800">{state.message}</p>;
  return null;
}
