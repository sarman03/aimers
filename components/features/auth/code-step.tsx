"use client";

import { useActionState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { FormSpinner } from "@/components/ui/form-spinner";
import { resendCode, submitNewPassword, verifyLoginCode, type OtpFormState } from "@/lib/auth/actions";
import { PASSWORD_MIN } from "@/lib/auth/password-rules";
import { PasswordInput } from "./password-input";

const inputClass =
  "mt-1.5 block h-14 w-full rounded-xl border border-navy-200 px-4 text-center text-2xl font-bold tracking-[0.5em] text-navy-900 focus:border-navy-700";

type Props = { email: string; next: string; notice?: string; testCode?: string; onChangeEmail: () => void; /** Also asks for a new password (forgot password). */ newPassword?: boolean };

export function CodeStep({ email, next, notice, testCode, onChangeEmail, newPassword = false }: Props) {
  const [state, verify, verifying] = useActionState<OtpFormState, FormData>(newPassword ? submitNewPassword : verifyLoginCode, { step: "code", email });
  const [resendState, resend, resending] = useActionState<OtpFormState, FormData>(resendCode, { step: "code", email });
  const { goTo } = state;
  useEffect(() => {
    if (goTo) window.location.assign(goTo);
  }, [goTo]);
  // Testing only, see lib/auth/testing-codes.ts: the server stops sending the code when that switch is off.
  const shownCode = resendState.testCode ?? testCode;
  useEffect(() => {
    if (shownCode) console.log(`Login code for ${email}: ${shownCode}`);
  }, [email, shownCode]);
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
        {newPassword && (
          <div>
            <label htmlFor="new-password" className="text-sm font-semibold text-navy-900">New password</label>
            <PasswordInput id="new-password" name="password" autoComplete="new-password" required minLength={PASSWORD_MIN} maxLength={128} aria-describedby="new-password-hint" className="block h-12 w-full rounded-xl border border-navy-200 px-4 text-navy-900" />
            <p id="new-password-hint" className="mt-1 text-xs text-slate-600">At least {PASSWORD_MIN} characters.</p>
          </div>
        )}
        {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}
        <Button type="submit" variant="cta" size="lg" className="w-full" disabled={verifying || !!goTo}>{goTo ? "Logging you in…" : verifying ? "Checking…" : newPassword ? "Save password and log in" : "Verify and continue"}</Button>
      </form>
      <div className="mt-4 flex items-center justify-between text-sm">
        <form action={resend}>
          <input type="hidden" name="email" value={email} />
          <button type="submit" disabled={resending} className="inline-flex min-h-11 items-center gap-2 font-semibold text-gold-700 hover:underline"><FormSpinner />Resend code</button>
        </form>
        <button type="button" onClick={onChangeEmail} className="min-h-11 font-semibold text-slate-600 hover:underline">Use a different email</button>
      </div>
    </div>
  );
}
