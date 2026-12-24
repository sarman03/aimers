"use client";

import { useActionState } from "react";
import { CheckCircle2 } from "lucide-react";
import { submitEnquiry, type EnquiryFormState } from "@/lib/enquiries/actions";
import { ENQUIRY_PURPOSES, ENQUIRY_PURPOSE_LABELS, type EnquiryPurpose } from "@/lib/enquiries/purposes";
import { keepValues } from "@/components/ui/keep-values";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const initial: EnquiryFormState = { status: "idle" };
const inputCls =
  "mt-1 block w-full rounded-lg border border-navy-200 bg-white px-3 py-2.5 text-sm text-navy-900 shadow-sm focus:border-navy-500 focus:outline-none focus:ring-2 focus:ring-gold-300";

function Field({ label, name, error, children }: { label: string; name: string; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={name} className="block text-sm font-medium text-navy-900">{label}</label>
      {children}
      {error && <p id={`${name}-error`} className="mt-1 text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
}

export function EnquiryForm({ source, defaultPurpose = "admission" }: { source: string; defaultPurpose?: EnquiryPurpose }) {
  const [state, action, pending] = useActionState(submitEnquiry, initial);
  const fe = state.fieldErrors ?? {};

  if (state.status === "success") {
    return (
      <div role="status" className="flex flex-col items-center gap-3 rounded-2xl bg-emerald-50 p-8 text-center">
        <CheckCircle2 className="h-10 w-10 text-emerald-600" />
        <p className="font-display text-lg font-semibold text-navy-900">{state.message}</p>
      </div>
    );
  }

  return (
    <form action={action} onSubmit={keepValues(action)} noValidate className="space-y-4">
      <input type="hidden" name="source" value={source} />
      <div className="hidden" aria-hidden>
        <label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" name="name" error={fe.name}>
          <input id="name" name="name" required autoComplete="name" className={cn(inputCls, fe.name && "border-red-400")} aria-invalid={!!fe.name} aria-describedby={fe.name ? "name-error" : undefined} />
        </Field>
        <Field label="Mobile number" name="mobile" error={fe.mobile}>
          <input id="mobile" name="mobile" type="tel" inputMode="numeric" required autoComplete="tel" className={cn(inputCls, fe.mobile && "border-red-400")} aria-invalid={!!fe.mobile} aria-describedby={fe.mobile ? "mobile-error" : undefined} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Email (optional)" name="email" error={fe.email}>
          <input id="email" name="email" type="email" autoComplete="email" className={cn(inputCls, fe.email && "border-red-400")} aria-invalid={!!fe.email} aria-describedby={fe.email ? "email-error" : undefined} />
        </Field>
        <Field label="Purpose" name="purpose" error={fe.purpose}>
          <select id="purpose" name="purpose" defaultValue={defaultPurpose} className={inputCls}>
            {ENQUIRY_PURPOSES.map((p) => <option key={p} value={p}>{ENQUIRY_PURPOSE_LABELS[p]}</option>)}
          </select>
        </Field>
      </div>
      <Field label="Message (optional)" name="message" error={fe.message}>
        <textarea id="message" name="message" rows={4} className={inputCls} />
      </Field>
      {state.status === "error" && state.message && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{state.message}</p>
      )}
      <Button type="submit" variant="cta" size="lg" disabled={pending} className="w-full sm:w-auto">
        {pending ? "Sending…" : "Send enquiry"}
      </Button>
    </form>
  );
}
