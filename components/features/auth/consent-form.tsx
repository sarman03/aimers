"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { confirmConsent } from "@/lib/auth/actions";

export function ConsentForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(confirmConsent, { done: false });
  if (state.done) {
    return <p role="status" className="rounded-xl bg-emerald-50 p-4 font-semibold text-emerald-800">Thank you. Your consent has been recorded.</p>;
  }
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="token" value={token} />
      {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      <Button type="submit" variant="cta" size="lg" className="w-full" disabled={pending}>I give my consent</Button>
    </form>
  );
}
