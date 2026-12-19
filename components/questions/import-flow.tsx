"use client";

import Link from "next/link";
import { AlertTriangle, CheckCircle2, Download } from "lucide-react";
import { startTransition, useActionState } from "react";
import { Table, Td, Th } from "@/components/admin/table";
import { Button, buttonClasses } from "@/components/ui/button";
import type { ImportState } from "@/lib/questions/form-action";

type Action = (prev: ImportState, fd: FormData) => Promise<ImportState>;

/** Upload → per-row preview → import. Nothing is saved until "Import N questions". */
export function ImportFlow({ base, previewAction, commitAction }: { base: string; previewAction: Action; commitAction: Action }) {
  const [checked, check, checking] = useActionState(previewAction, {});
  const [saved, save, saving] = useActionState(commitAction, {});
  // The newer of the two results decides what is shown.
  const done = saved.done && (saved.at ?? 0) > (checked.at ?? 0) ? saved.done : null;
  const p = checked.preview;
  const problems = p?.preview.filter((r) => !r.ok) ?? [];

  if (done) {
    return (
      <div role="status" className="max-w-3xl rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-900">
        <p className="flex items-center gap-2 font-semibold"><CheckCircle2 className="h-5 w-5" aria-hidden /> {done}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href={base} className={buttonClasses({ variant: "secondary" })}>See the questions</Link>
          <a href={`${base}/import`} className={buttonClasses({ variant: "ghost" })}>Import another file</a>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-6">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          startTransition(() => check(fd));
        }}
        className="grid max-w-3xl gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:p-6"
      >
        <div>
          <label htmlFor="import-file" className="text-sm font-semibold text-navy-900">CSV or Excel file</label>
          <input id="import-file" name="file" type="file" required accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" aria-describedby="import-hint" className="mt-1.5 block w-full rounded-lg border border-navy-200 bg-white text-sm text-navy-900 file:mr-3 file:min-h-11 file:cursor-pointer file:border-0 file:bg-navy-900 file:px-4 file:font-semibold file:text-white" />
          <p id="import-hint" className="mt-1 text-xs text-slate-600">Up to 1,000 questions and 2 MB per file. Subjects and exams must already exist.</p>
        </div>
        <label className="flex min-h-11 items-center gap-3 text-sm font-medium text-navy-900">
          <input type="checkbox" name="createMissing" defaultChecked={p?.createMissing} className="h-5 w-5 accent-navy-900" /> Create missing chapters and topics
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={checking} data-busy={checking ? "" : undefined}>{checking ? "Checking…" : "Check file"}</Button>
          <a href={`${base}/export?template=1&format=csv`} download className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-navy-800 underline-offset-4 hover:underline"><Download className="h-4 w-4" aria-hidden /> CSV template</a>
          <a href={`${base}/export?template=1&format=xlsx`} download className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-navy-800 underline-offset-4 hover:underline"><Download className="h-4 w-4" aria-hidden /> Excel template</a>
        </div>
        {checked.error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-800">{checked.error}</p>}
      </form>

      {p && (
        <section aria-labelledby="preview-heading" className="grid gap-4">
          <div>
            <h2 id="preview-heading" className="text-xl font-bold">Preview of {p.fileName}</h2>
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
              <Button type="submit" disabled={saving} data-busy={saving ? "" : undefined}>{saving ? "Importing…" : p.validCount === 1 ? "Import 1 question" : `Import ${p.validCount} questions`}</Button>
              {p.errorCount > 0 && <span className="text-sm text-slate-600">Or fix the file and check it again.</span>}
            </form>
          )}
          {saved.error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-800">{saved.error}</p>}
          {problems.length > 0 && (
            <div>
              <h3 className="mb-2 flex items-center gap-2 font-bold text-red-800"><AlertTriangle className="h-4 w-4" aria-hidden /> Rows with problems</h3>
              <Table caption="Rows with problems" head={<><Th>Row</Th><Th>Question</Th><Th>Problems</Th></>}>
                {problems.map((r) => (
                  <tr key={r.line}>
                    <Td className="tabular-nums">{r.line}</Td>
                    <Td className="max-w-xs [overflow-wrap:anywhere]">{r.question || <span className="text-slate-500">(empty)</span>}</Td>
                    <Td><ul className="list-disc pl-4 text-red-800">{r.errors.map((e) => <li key={e}>{e}</li>)}</ul></Td>
                  </tr>
                ))}
              </Table>
            </div>
          )}
          {p.validCount > 0 && (
            <div>
              <h3 className="mb-2 font-bold">Ready to import</h3>
              <Table caption="Rows ready to import" head={<><Th>Row</Th><Th>Question</Th><Th>Subject › chapter › topic</Th><Th>Options</Th><Th>Answer</Th></>}>
                {p.preview.filter((r) => r.ok).slice(0, 200).map((r) => (
                  <tr key={r.line}>
                    <Td className="tabular-nums">{r.line}</Td>
                    <Td className="max-w-xs [overflow-wrap:anywhere]">{r.question}</Td>
                    <Td>
                      {[r.subject, r.chapter, r.topic].filter(Boolean).join(" › ")}
                      {r.creates.length > 0 && <span className="block text-xs font-semibold text-gold-700">Creates {r.creates.join(" and ")}</span>}
                    </Td>
                    <Td className="tabular-nums">{r.options}</Td>
                    <Td className="font-semibold">{r.correct}</Td>
                  </tr>
                ))}
              </Table>
              {p.validCount > 200 && <p className="mt-2 text-sm text-slate-600">Showing the first 200 of {p.validCount}.</p>}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
