"use client";

import { X } from "lucide-react";
import { useId, useRef } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { JoinSteps } from "./join-steps";

/** "Enrol" for signed-out visitors: asks them to create an account (or log in) first, then brings them back to what they chose. */
export function EnrolDialogButton({ enrolHref, series, name, className }: { enrolHref: string; series?: boolean; name?: string; className?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const next = `?next=${encodeURIComponent(enrolHref)}`;
  const close = () => dialog.current?.close();
  return (
    <>
      <Button type="button" variant="cta" size="lg" className={className} aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>Enrol{name && <span className="sr-only"> in {name}</span>}</Button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        onClick={(e) => { if (e.target === e.currentTarget) close(); }}
        className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-2xl bg-white p-0 text-navy-900 shadow-2xl backdrop:bg-night/70"
      >
        <div className="relative p-6 pt-8 text-center">
          <button type="button" onClick={close} aria-label="Close" className="absolute right-2 top-2 inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-navy-50 hover:text-navy-900">
            <X className="h-5 w-5" aria-hidden />
          </button>
          <h2 id={titleId} className="px-8 font-display text-2xl font-bold">Create an account first</h2>
          <p className="mt-2 text-[15px] text-slate-600">You need a free account to enrol. We&rsquo;ll bring you straight back to this {series ? "test series" : "course"}.</p>
          <JoinSteps series={series} className="mt-5 rounded-xl bg-mist p-4" />
          <ButtonLink href={`/register${next}`} variant="cta" size="lg" className="mt-6 w-full" autoFocus onClick={close}>Create account</ButtonLink>
          <p className="mt-5 text-sm text-slate-600">Already have an account?</p>
          <ButtonLink href={`/login${next}`} variant="outline" size="lg" className="mt-2 w-full" onClick={close}>Log in</ButtonLink>
        </div>
      </dialog>
    </>
  );
}
