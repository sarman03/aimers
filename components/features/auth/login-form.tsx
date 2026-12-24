"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { logIn, requestDeviceSwitch, type OtpFormState } from "@/lib/auth/actions";
import { CodeStep } from "./code-step";
import { PasswordInput } from "./password-input";

const inputClass = "mt-1.5 block h-12 w-full rounded-xl border border-navy-200 px-4 text-navy-900";
const linkClass = "font-semibold text-gold-700 hover:underline";

export function LoginForm() {
  const next = useSearchParams().get("next") ?? "";
  const [state, action, pending] = useActionState<OtpFormState, FormData>(logIn, { step: "email" });
  const [switching, askForCode, asking] = useActionState<OtpFormState, FormData>(requestDeviceSwitch, { step: "email" });
  const [startedOver, setStartedOver] = useState(false);
  const withNext = (path: string) => (next ? `${path}?next=${encodeURIComponent(next)}` : path);
  const { goTo } = state;
  // A full page load, not redirect(): Next would replay the earlier redirect to /login and land back here.
  useEffect(() => {
    if (goTo) window.location.assign(goTo);
  }, [goTo]);

  if (switching.step === "code" && switching.email && !startedOver) {
    return <CodeStep email={switching.email} next={next} notice={switching.message} testCode={switching.testCode} onChangeEmail={() => setStartedOver(true)} />;
  }
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <label className="block">
        <span className="text-sm font-semibold text-navy-900">Email address</span>
        <input name="email" type="email" autoComplete="email" required defaultValue={state.email} className={inputClass} />
      </label>
      <div>
        <label htmlFor="login-password" className="text-sm font-semibold text-navy-900">Password</label>
        <PasswordInput id="login-password" name="password" autoComplete="current-password" required className={inputClass} />
      </div>
      {state.error && <p role="alert" className="text-sm font-medium text-red-700">{state.error}</p>}
      {state.blocked && (
        <div className="rounded-xl border border-navy-200 bg-mist p-4 text-sm text-slate-700">
          <p>Can&apos;t reach that device, or cleared your browser? We can email you a code that logs it out.</p>
          <Button type="submit" variant="outline" formNoValidate formAction={(fd) => { setStartedOver(false); askForCode(fd); }} className="mt-3" disabled={asking || pending}>
            {asking ? "Sending…" : "Email me a code"}
          </Button>
          {switching.error && <p role="alert" className="mt-2 font-medium text-red-700">{switching.error}</p>}
        </div>
      )}
      <p className="text-sm"><Link href={withNext("/forgot-password")} className={linkClass}>Forgot password?</Link></p>
      <Button type="submit" variant="cta" size="lg" className="w-full" disabled={pending || !!goTo}>{goTo ? "Logging you in…" : pending ? "Checking…" : "Log in"}</Button>
      <p className="text-center text-sm text-slate-600">
        New to Aimers? <Link href={withNext("/register")} className={linkClass}>Create an account</Link>
      </p>
    </form>
  );
}
