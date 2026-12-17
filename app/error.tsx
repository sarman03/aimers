"use client";

import { useEffect } from "react";
import { Logo } from "@/components/brand/logo";
import { ButtonLink, buttonClasses } from "@/components/ui/button";
import { reportClientError } from "@/lib/monitoring/client";

/** Shown when a page fails to load. The error is reported with its digest so it can be matched to the server log. */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = typeof error === "object" && error !== null && "digest" in error ? String((error as { digest: unknown }).digest) : undefined;
  useEffect(() => {
    reportClientError(error, { digest, kind: "boundary" });
  }, [error, digest]);
  return (
    <main id="main" className="flex min-h-screen flex-col items-center justify-center gap-6 px-4 text-center">
      <Logo />
      <h1 className="text-3xl font-extrabold">Something went wrong</h1>
      <p className="max-w-md text-slate-600">
        This page couldn&rsquo;t load. Please try again. If it keeps happening, contact us and mention the code below.
      </p>
      <div className="flex gap-3">
        <button type="button" onClick={() => retry()} className={buttonClasses()}>Try again</button>
        <ButtonLink href="/" variant="outline">Go home</ButtonLink>
      </div>
      {digest && <p className="text-xs text-slate-500">Error code: {digest}</p>}
    </main>
  );
}
