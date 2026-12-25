"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useActionState, useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { keepValues } from "@/components/ui/keep-values";
import { toast } from "@/components/ui/toast";
import { submitRegistration, type OtpFormState } from "@/lib/auth/actions";
import { courseSlugFromNext } from "@/lib/auth/enrol-path";
import type { EnrolChoice } from "@/lib/content/test-series";
import { MIN_AGE, QUALIFICATIONS, STREAM_OPTIONS } from "@/lib/auth/registration-schema";
import { PASSWORD_MIN } from "@/lib/auth/password-rules";
import { CodeStep } from "./code-step";
import { PasswordInput } from "./password-input";

const loginLinkClass = "font-semibold text-gold-700 hover:underline";
type Option = { value: string; label: string };
const inputClass = "mt-1.5 block h-12 w-full rounded-xl border border-navy-200 bg-white px-4 text-navy-900 aria-[invalid=true]:border-red-500";

function Field({ label, name, error, children }: { label: string; name: string; error?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={name} className="text-sm font-semibold text-navy-900">{label}</label>
      {children}
      {error && <p id={`${name}-error`} className="mt-1 text-sm text-red-700">{error}</p>}
    </div>
  );
}

/** Reads ?next= only here, so the form itself stays in the prerendered page. */
function CodeStepWithNext(props: Omit<ComponentProps<typeof CodeStep>, "next">) {
  return <CodeStep {...props} next={useSearchParams().get("next") ?? ""} />;
}

function LoginLink() {
  const next = useSearchParams().get("next");
  return <Link href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"} className={loginLinkClass}>Log in</Link>;
}

function CourseSelect({ choices, selected = "" }: { choices: EnrolChoice[]; selected?: string }) {
  const options = (isSeries: boolean) => choices.filter((c) => c.isSeries === isSeries).map((c) => <option key={c.slug} value={c.title}>{c.title}</option>);
  const hasSeries = choices.some((c) => c.isSeries);
  return (
    <select id="coursePreference" name="coursePreference" defaultValue={selected} className={inputClass}>
      <option value="">Not sure yet</option>
      {hasSeries ? <><optgroup label="Courses">{options(false)}</optgroup><optgroup label="Test series only">{options(true)}</optgroup></> : options(false)}
    </select>
  );
}

/** Starts on the course or test series the visitor pressed Enrol on. */
function CourseSelectFromNext({ choices }: { choices: EnrolChoice[] }) {
  const slug = courseSlugFromNext(useSearchParams().get("next"));
  return <CourseSelect choices={choices} selected={choices.find((c) => c.slug === slug)?.title} />;
}

type FormProps = { exams: Option[]; choices: EnrolChoice[]; years: number[]; defaultYear: number };

export function RegistrationForm({ exams, choices, years, defaultYear }: FormProps) {
  const [state, action, pending] = useActionState<OtpFormState, FormData>(submitRegistration, { step: "email" });
  const [dob, setDob] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const [restart, setRestart] = useState(false);
  const fe = state.fieldErrors ?? {};
  // Each submit returns a new state, so trying the same email again shows the message again.
  useEffect(() => {
    if (state.accountExists && state.error) toast(state.error, "error");
    // The button is at the bottom of a long form: go up to the first field to correct.
    if (state.fieldErrors) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [state]);

  if (state.step === "code" && state.email && !restart) {
    return (
      <Suspense>
        <CodeStepWithNext email={state.email} notice={state.message} testCode={state.testCode} onChangeEmail={() => setRestart(true)} />
      </Suspense>
    );
  }
  const a = (name: string) => ({
    id: name,
    name,
    "aria-invalid": fe[name] ? true : undefined,
    "aria-describedby": fe[name] ? `${name}-error` : undefined,
  });

  const send = (fd: FormData) => {
    setRestart(false);
    action(fd);
  };

  return (
    <form
      ref={form}
      action={send}
      onSubmit={keepValues(send)}
      className="grid gap-4 sm:grid-cols-2"
    >
      <Field label="Full name" name="name" error={fe.name}><input {...a("name")} autoComplete="name" required className={inputClass} /></Field>
      <Field label="Email address" name="email" error={fe.email}><input {...a("email")} type="email" autoComplete="email" required className={inputClass} /></Field>
      <Field label="Mobile number" name="mobile" error={fe.mobile}><input {...a("mobile")} type="tel" inputMode="tel" autoComplete="tel-national" required className={inputClass} /></Field>
      <Field label="Date of birth" name="dateOfBirth" error={fe.dateOfBirth}>
        <input {...a("dateOfBirth")} type="date" required value={dob} onChange={(e) => setDob(e.target.value)} className={inputClass} />
        {!fe.dateOfBirth && <p className="mt-1 text-xs text-slate-600">You must be at least {MIN_AGE} to join.</p>}
      </Field>
      <Field label="City" name="city" error={fe.city}><input {...a("city")} autoComplete="address-level2" required className={inputClass} /></Field>
      <Field label="State" name="state" error={fe.state}><input {...a("state")} autoComplete="address-level1" defaultValue="Punjab" required className={inputClass} /></Field>
      <Field label="Current qualification" name="qualification" error={fe.qualification}>
        <select {...a("qualification")} required defaultValue="" className={inputClass}>
          <option value="" disabled>Choose…</option>
          {QUALIFICATIONS.map((q) => <option key={q}>{q}</option>)}
        </select>
      </Field>
      <Field label="Stream" name="stream" error={fe.stream}>
        <select {...a("stream")} required defaultValue="" className={inputClass}>
          <option value="" disabled>Choose…</option>
          {STREAM_OPTIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
      </Field>
      <Field label="Target exam" name="targetExam" error={fe.targetExam}>
        <select {...a("targetExam")} required defaultValue="" className={inputClass}>
          <option value="" disabled>Choose…</option>
          {exams.map((e) => <option key={e.value} value={e.value}>{e.label}</option>)}
        </select>
      </Field>
      <Field label="Target year" name="targetYear" error={fe.targetYear}>
        <select {...a("targetYear")} required defaultValue={String(defaultYear)} className={inputClass}>
          {years.map((y) => <option key={y}>{y}</option>)}
        </select>
      </Field>
      <div className="sm:col-span-2">
        <Field label="Course or test series you are interested in" name="coursePreference" error={fe.coursePreference}>
          <Suspense fallback={<CourseSelect choices={choices} />}><CourseSelectFromNext choices={choices} /></Suspense>
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Field label="Password" name="password" error={fe.password}>
          <PasswordInput {...a("password")} autoComplete="new-password" required minLength={PASSWORD_MIN} maxLength={128} className={inputClass} />
        </Field>
        <p className="mt-1 text-xs text-slate-600">Create your own password for your Aimers account. Use at least {PASSWORD_MIN} characters.</p>
      </div>

      <div className="sm:col-span-2">
        <label className="flex items-start gap-3">
          <input name="acceptTerms" type="checkbox" required className="mt-0.5 h-5 w-5 shrink-0 accent-navy-900" aria-invalid={fe.acceptTerms ? true : undefined} />
          <span className="text-sm text-slate-700">I agree to the Terms &amp; Conditions and Privacy Policy</span>
        </label>
        <p className="mt-1 pl-8 text-xs text-slate-600">
          Read the <Link href="/terms" className="font-semibold text-gold-700 underline">Terms &amp; Conditions</Link> and{" "}
          <Link href="/privacy" className="font-semibold text-gold-700 underline">Privacy Policy</Link>.
        </p>
        {fe.acceptTerms && <p className="mt-1 text-sm text-red-700">{fe.acceptTerms}</p>}
      </div>
      {state.error && <p role="alert" className="text-sm font-medium text-red-700 sm:col-span-2">{state.error}</p>}
      <div className="sm:col-span-2">
        <Button type="submit" variant="cta" size="lg" className="w-full" disabled={pending}>{pending ? "Creating account…" : "Create account"}</Button>
        <p className="mt-4 text-center text-sm text-slate-600">
          Already registered? <Suspense fallback={<Link href="/login" className={loginLinkClass}>Log in</Link>}><LoginLink /></Suspense>
        </p>
      </div>
    </form>
  );
}
