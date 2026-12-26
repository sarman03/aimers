"use client";

import Link from "next/link";
import { CheckCircle2, Download } from "lucide-react";
import { startTransition, useActionState } from "react";
import { Button, buttonClasses } from "@/components/ui/button";
import { FileField, ProblemRows, ReadyRows } from "./import-parts";
import type { ImportState } from "@/lib/questions/form-action";

type Action = (prev: ImportState, fd: FormData) => Promise<ImportState>;

/** Template → upload → check each row → add. Nothing is saved until "Add N questions". */
export function ImportFlow({ base, previewAction, commitAction }: { base: string; previewAction: Action; commitAction: Action }) {
  const [checked, check, checking] = useActionState(previewAction, {});
  const [saved, save, saving] = useActionState(commitAction, {});
  // The newer of the two results decides what is shown.
  const done = saved.done && (saved.at ?? 0) > (checked.at ?? 0) ? saved.done : null;
  const p = checked.preview;
  const link = "inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-navy-800 underline-offset-4 hover:underline";

  if (done) {
    return (
      <div role="status" className="max-w-3xl rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-900">
        <p className="flex items-center gap-2 font-semibold"><CheckCircle2 className="h-5 w-5" aria-hidden /> {done}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href={base} className={buttonClasses({ variant: "secondary" })}>See the questions</Link>
          <a href={`${base}/import`} className={buttonClasses({ variant: "ghost" })}>Upload another file</a>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <section aria-labelledby="step-template" className="max-w-3xl rounded-2xl border border-navy-100 bg-white p-5 sm:p-6">
        <h2 id="step-template" className="font-bold">1. Fill the template</h2>
        <p className="mt-1 text-sm text-slate-700">Each row is one question. The Excel file has two more sheets: one explains every column, the other lists the chapters and topics you can use.</p>
        <div className="mt-2 flex flex-wrap items-center gap-x-5">
          <a href={`${base}/export?template=1&format=xlsx`} download className={link}><Download className="h-4 w-4" aria-hidden /> Excel template</a>
          <a href={`${base}/export?template=1&format=csv`} download className={link}><Download className="h-4 w-4" aria-hidden /> CSV template</a>
        </div>
      </section>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          startTransition(() => check(fd));
        }}
        className="grid max-w-3xl gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:p-6"
      >
        <h2 className="font-bold">2. Upload it</h2>
        <FileField label="Excel or CSV file" hint="Up to 1,000 questions and 2 MB per file. Subjects and exams must already exist." />
        <label className="flex min-h-11 items-center gap-3 text-sm font-medium text-navy-900">
          <input type="checkbox" name="createMissing" defaultChecked={p?.createMissing} className="h-5 w-5 accent-navy-900" /> Create missing chapters and topics
        </label>
        <div>
          <Button type="submit" disabled={checking} data-busy={checking ? "" : undefined}>{checking ? "Checking…" : "Check file"}</Button>
        </div>
        {checked.error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-800">{checked.error}</p>}
      </form>

      {p && (
        <section aria-labelledby="preview-heading" className="grid grid-cols-[minmax(0,1fr)] gap-4">
          <div>
            <h2 id="preview-heading" className="text-xl font-bold [overflow-wrap:anywhere]">3. Check {p.fileName}</h2>
            <p role="status" className="mt-1 text-slate-700">
              {p.validCount === 1 ? "1 question is ready" : `${p.validCount} questions are ready`}
              {p.errorCount > 0 && <> · <span className="font-semibold text-red-800">{p.errorCount === 1 ? "1 row has problems" : `${p.errorCount} rows have problems`} and will be skipped</span></>}
            </p>
          </div>
          {p.batchId && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                startTransition(() => save(fd));
              }}
              className="flex flex-wrap items-center gap-3"
            >
              <input type="hidden" name="batchId" value={p.batchId} />
              <Button type="submit" disabled={saving} data-busy={saving ? "" : undefined}>{saving ? "Adding…" : p.validCount === 1 ? "Add 1 question" : `Add ${p.validCount} questions`}</Button>
              {p.errorCount > 0 && <span className="text-sm text-slate-600">Or fix the file and check it again.</span>}
            </form>
          )}
          {saved.error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-800">{saved.error}</p>}
          <ProblemRows rows={p.preview} />
          <ReadyRows rows={p.preview} title="Ready to add" />
        </section>
      )}
    </div>
  );
}
