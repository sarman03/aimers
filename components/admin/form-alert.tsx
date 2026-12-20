import type { AdminFormState } from "@/lib/admin/form-data";

/** The server's problem with the form. Success messages show as a toast (useAdminAction). */
export function FormAlert({ state }: { state: AdminFormState }) {
  if (state.error) return <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-800">{state.error}</p>;
  return null;
}
