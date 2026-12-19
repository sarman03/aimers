"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { startLogin, type OtpFormState } from "@/lib/auth/actions";
import { CodeStep } from "./code-step";
import { PasswordInput } from "./password-input";

const inputClass = "mt-1.5 block h-12 w-full rounded-xl border border-navy-200 px-4 text-navy-900";
const linkClass = "font-semibold text-gold-700 hover:underline";

export function LoginForm() {
  const next = useSearchParams().get("next") ?? "";
  const [state, action, pending] = useActionState<OtpFormState, FormData>(startLogin, { step: "email" });
  const [changing, setChanging] = useState(false);
  const withNext = (path: string) => (next ? `${path}?next=${encodeURIComponent(next)}` : path);

  if (state.step === "code" && state.email && !changing) {
    return <CodeStep email={state.email} next={next} notice={state.message} testCode={state.testCode} onChangeEmail={() => setChanging(true)} />;
  }
  return (
    <form
      action={(fd) => {
        setChanging(false);
        return action(fd);
      }}
      className="space-y-4"
    >
      <label className="block">
        <span className="text-sm font-semibold text-navy-900">Email address</span>
        <input name="email" type="email" autoComplete="email" required defaultValue={state.email} className={inputClass} />
      </label>
      <div>
        <label htmlFor="login-password" className="text-sm font-semibold text-navy-900">Password</label>
        <PasswordInput id="login-password" name="password" autoComplete="current-password" required className={inputClass} />
      </div>
      {state.error && <p role="alert" className="text-sm font-medium text-red-700">{state.error}</p>}
      <p className="text-sm"><Link href={withNext("/forgot-password")} className={linkClass}>Forgot your password, or never set one?</Link></p>
      <Button type="submit" variant="cta" size="lg" className="w-full" disabled={pending}>{pending ? "Checking…" : "Continue"}</Button>
      <p className="text-center text-sm text-slate-600">
        New to Aimers? <Link href={withNext("/register")} className={linkClass}>Create an account</Link>
      </p>
    </form>
  );
}
