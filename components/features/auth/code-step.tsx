"use client";

import { useActionState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { requestLoginCode, verifyLoginCode, type OtpFormState } from "@/lib/auth/actions";

const inputClass =
  "mt-1.5 block h-14 w-full rounded-xl border border-navy-200 px-4 text-center text-2xl font-bold tracking-[0.5em] text-navy-900 focus:border-navy-700";

export function CodeStep({ email, next, notice, onChangeEmail }: { email: string; next: string; notice?: string; onChangeEmail: () => void }) {
  const [state, verify, verifying] = useActionState<OtpFormState, FormData>(verifyLoginCode, { step: "code", email });
  const [resendState, resend, resending] = useActionState<OtpFormState, FormData>(requestLoginCode, { step: "code", email });
  const { goTo } = state;
  useEffect(() => {
    if (goTo) window.location.assign(goTo);
  }, [goTo]);
  const error = state.error ?? resendState.error;
  const info = resendState.message ?? notice;

  return (
    <div>
      {info && <p role="status" className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{info}</p>}
      <form action={verify} className="mt-5 space-y-4">
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="next" value={next} />
        <label className="block">
          <span className="text-sm font-semibold text-navy-900">6-digit code</span>
          <input name="otp" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required autoFocus className={inputClass} />
        </label>
        {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}
        <Button type="submit" variant="cta" size="lg" className="w-full" disabled={verifying || !!goTo}>{goTo ? "Logging you in…" : verifying ? "Checking…" : "Verify and continue"}</Button>
      </form>
      <div className="mt-4 flex items-center justify-between text-sm">
        <form action={resend}>
          <input type="hidden" name="email" value={email} />
          <input type="hidden" name="resend" value="1" />
          <button type="submit" disabled={resending} className="min-h-11 font-semibold text-gold-700 hover:underline">Resend code</button>
        </form>
        <button type="button" onClick={onChangeEmail} className="min-h-11 font-semibold text-slate-600 hover:underline">Use a different email</button>
      </div>
    </div>
  );
}
