"use client";

import { useActionState, useEffect, useRef } from "react";
import { PasswordInput } from "@/components/features/auth/password-input";
import { Button } from "@/components/ui/button";
import { changeTemporaryPassword, type ChangePasswordState } from "@/lib/auth/actions";
import { PASSWORD_MIN } from "@/lib/auth/password-rules";

const inputClass = "mt-1.5 block h-12 w-full rounded-xl border border-navy-200 px-4 text-navy-900";

/** Opens over the dashboard after a login with a temporary password, and stays until a new password is saved. */
export function ChangePasswordDialog() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, action, pending] = useActionState<ChangePasswordState, FormData>(changeTemporaryPassword, {});
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);
  useEffect(() => {
    if (state.done) window.location.reload();
  }, [state.done]);
  return (
    <dialog
      ref={dialog}
      aria-labelledby="change-password-title"
      // Esc would close it; the new password comes first.
      onCancel={(e) => e.preventDefault()}
      className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-2xl bg-white p-6 text-navy-900 shadow-2xl backdrop:bg-night/70"
    >
      <h2 id="change-password-title" className="text-xl font-bold">Choose your own password</h2>
      <p className="mt-1 text-sm text-slate-600">You logged in with a temporary password. Choose a new one to use from now on.</p>
      <form action={action} className="mt-5 space-y-4">
        <div>
          <label htmlFor="new-password" className="text-sm font-semibold">New password</label>
          <PasswordInput id="new-password" name="password" autoComplete="new-password" required minLength={PASSWORD_MIN} maxLength={128} aria-describedby="new-password-hint" className={inputClass} />
          <p id="new-password-hint" className="mt-1 text-xs text-slate-600">At least {PASSWORD_MIN} characters.</p>
        </div>
        <div>
          <label htmlFor="confirm-password" className="text-sm font-semibold">Type it again</label>
          <PasswordInput id="confirm-password" name="confirm" autoComplete="new-password" required minLength={PASSWORD_MIN} maxLength={128} className={inputClass} />
        </div>
        {state.error && <p role="alert" className="text-sm font-medium text-red-700">{state.error}</p>}
        <Button type="submit" variant="cta" size="lg" className="w-full" disabled={pending || state.done}>{state.done ? "Saved" : pending ? "Saving…" : "Save new password"}</Button>
      </form>
    </dialog>
  );
}
