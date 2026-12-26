"use client";

import { Download } from "lucide-react";
import { startTransition, useActionState } from "react";
import { Table, Td, Th } from "@/components/admin/table";
import { FileField } from "@/components/questions/import-parts";
import { Button } from "@/components/ui/button";
import type { PlanUploadState } from "@/lib/plan/form-action";
import { planDays } from "@/lib/plan/labels";
import { cn } from "@/lib/utils";

type Action = (prev: PlanUploadState, fd: FormData) => Promise<PlanUploadState>;
const entries = (n: number) => (n === 1 ? "1 entry" : `${n} entries`);

/** Upload, check, then add. Nothing is saved until "Add to the plan", and only when every row is right. */
export function PlanUpload({ template, previewAction, commitAction }: { template: string; previewAction: Action; commitAction: Action }) {
  const [checked, check, checking] = useActionState(previewAction, {});
  const [saved, save, saving] = useActionState(commitAction, {});
  const p = checked.preview;
  const failed = Boolean(p?.batchId) && saved.failed === p?.batchId;
  const wrong = p?.rows.filter((r) => r.errors.length > 0) ?? [];
  const link = "inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-navy-800 underline-offset-4 hover:underline";
  const send = (run: (fd: FormData) => void) => (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => run(fd));
  };
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <section aria-labelledby="step-template" className="max-w-3xl rounded-2xl border border-navy-100 bg-white p-5 sm:p-6">
        <h2 id="step-template" className="font-bold">1. Fill the template</h2>
        <p className="mt-1 text-sm text-slate-700">Each row is one entry: a chapter&apos;s classes, a PYQ day, a test or a revision day. The second sheet explains every column and lists the names of your batches and test series.</p>
        <div className="mt-2 flex flex-wrap items-center gap-x-5">
          <a href={template} download className={link}><Download className="h-4 w-4" aria-hidden /> Excel template</a>
          <a href={`${template}?format=csv`} download className={link}><Download className="h-4 w-4" aria-hidden /> CSV template</a>
        </div>
      </section>
      <form onSubmit={send(check)} className="grid max-w-3xl gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:p-6">
        <h2 className="font-bold">2. Upload it</h2>
        <FileField label="Excel or CSV file" hint="Up to 1,000 rows and 2 MB." />
        <div><Button type="submit" disabled={checking || saving} data-busy={checking ? "" : undefined}>{checking ? "Checking…" : "Check file"}</Button></div>
        {checked.error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-800">{checked.error}</p>}
      </form>
      {p && (
        <section aria-labelledby="preview-heading" className="grid grid-cols-[minmax(0,1fr)] gap-4">
          <div>
            <h2 id="preview-heading" className="text-xl font-bold [overflow-wrap:anywhere]">3. Check {p.fileName}</h2>
            <p role="status" className="mt-1 text-slate-700">
              {failed ? "This file wasn't saved." : p.batchId
                ? `No problems found in ${entries(p.rows.length)}. Look through the dates, then add them.`
                : <span className="font-semibold text-red-800">{wrong.length === 1 ? "1 row has a problem" : `${wrong.length} rows have problems`}. Correct the file and upload it again. Nothing has been saved.</span>}
            </p>
          </div>
          {p.ignored.length > 0 && <p className="rounded-lg bg-gold-50 p-3 text-sm text-navy-900">These columns aren&apos;t in the template and were ignored: <strong>{p.ignored.join(", ")}</strong>. Check their spelling.</p>}
          {p.batchId && !failed && (
            <form onSubmit={send(save)}>
              <input type="hidden" name="batchId" value={p.batchId} />
              <Button type="submit" disabled={saving || checking} data-busy={saving ? "" : undefined}>{saving ? "Adding…" : `Add ${entries(p.rows.length)} to the plan`}</Button>
            </form>
          )}
          {failed && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-800">{saved.error}</p>}
          <Table caption={wrong.length ? "Rows with problems" : "Entries in this file"} head={<><Th>Row</Th><Th>Dates</Th><Th>What</Th><Th>Subject</Th><Th>For</Th>{wrong.length > 0 && <Th>Problems</Th>}</>}>
            {(wrong.length ? wrong : p.rows).map((r) => (
              <tr key={r.line}>
                <Td className="tabular-nums">{r.line}</Td>
                <Td className="whitespace-nowrap">{r.fromDay ? `${planDays({ fromDay: r.fromDay, toDay: r.toDay })} ${r.fromDay.slice(0, 4)}` : "—"}</Td>
                <Td className="max-w-sm [overflow-wrap:anywhere]"><span className="font-semibold">{r.kind}: {r.title}</span>{r.syllabus && <span className="block text-xs text-slate-600">{r.syllabus}</span>}</Td>
                <Td>{r.subject}</Td>
                <Td className="max-w-xs text-xs [overflow-wrap:anywhere]">{r.for}</Td>
                {wrong.length > 0 && <Td><ul className={cn("text-red-800", r.errors.length > 1 && "list-disc pl-4")}>{r.errors.map((e) => <li key={e}>{e}</li>)}</ul></Td>}
              </tr>
            ))}
          </Table>
        </section>
      )}
    </div>
  );
}
