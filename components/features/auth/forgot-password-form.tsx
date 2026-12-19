"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { requestPasswordReset, type OtpFormState } from "@/lib/auth/actions";
import { CodeStep } from "./code-step";

export function ForgotPasswordForm() {
  const next = useSearchParams().get("next") ?? "";
  const [state, action, pending] = useActionState<OtpFormState, FormData>(requestPasswordReset, { step: "email" });
  const [changing, setChanging] = useState(false);

  if (state.step === "code" && state.email && !changing) {
    return <CodeStep email={state.email} next={next} notice={state.message} testCode={state.testCode} onChangeEmail={() => setChanging(true)} newPassword />;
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
        <input name="email" type="email" autoComplete="email" required defaultValue={state.email} className="mt-1.5 block h-12 w-full rounded-xl border border-navy-200 px-4 text-navy-900" />
      </label>
      {state.error && <p role="alert" className="text-sm font-medium text-red-700">{state.error}</p>}
      <Button type="submit" variant="cta" size="lg" className="w-full" disabled={pending}>{pending ? "Sending…" : "Send code"}</Button>
      <p className="text-center text-sm text-slate-600">
        <Link href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"} className="font-semibold text-gold-700 hover:underline">Back to login</Link>
      </p>
    </form>
  );
}
