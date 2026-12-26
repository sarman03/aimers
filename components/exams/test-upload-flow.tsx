"use client";

import { AlertTriangle, Download } from "lucide-react";
import { startTransition, useActionState } from "react";
import { FileField, ProblemRows, ReadyRows } from "@/components/questions/import-parts";
import { Button } from "@/components/ui/button";
import { istDateTime } from "@/lib/admin/dates";
import { AREA_TEXT } from "@/lib/exams/area";
import { ANSWER_POLICY_LABELS, TEST_TYPE_LABELS } from "@/lib/exams/labels";
import { PATTERN_KEYS, PATTERNS, patternTotals } from "@/lib/exams/patterns";
import type { TestUploadPreview } from "@/lib/exams/upload";
import type { TestUploadState } from "@/lib/exams/upload-form";
import { formatDateTime } from "@/lib/format";

type Action = (prev: TestUploadState, fd: FormData) => Promise<TestUploadState>;

const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
const yes = (v: boolean) => (v ? "Yes" : "No");
const when = (v: string | null, none: string) => (v ? formatDateTime(istDateTime(v).toISOString()) : none);

/** The test exactly as it will be made, dates written out so day and month can't be mistaken. */
function Summary({ p }: { p: TestUploadPreview }) {
  const d = p.details;
  if (!d) return null;
  const marks = p.sections.reduce((n, s) => n + s.marksPerQuestion * s.questions, 0);
  const facts: [string, string][] = [
    [AREA_TEXT[d.area].who, p.givenTo.join(", ") || "None"],
    ["Type", TEST_TYPE_LABELS[d.type]],
    ["Duration", `${d.durationMin} minutes`],
    ["Total", `${count(p.rows.length, "question")}, ${count(marks, "mark")}`],
    ["Opens", when(d.windowStart, "As soon as it is published")],
    ["Closes", when(d.windowEnd, "Never")],
    ["Attempts allowed", String(d.maxAttempts)],
    ["Pass mark", d.passingPercent === null ? "None" : `${d.passingPercent}%`],
    ["Free for everyone", yes(d.isFree)],
    ["Shuffle", d.shuffleQuestions || d.shuffleOptions ? [d.shuffleQuestions && "Questions", d.shuffleOptions && "Options"].filter(Boolean).join(" and ") : "No"],
    ["Option E (skip)", d.skipOption ? "Added to every question" : "No"],
    ["Answers shown", ANSWER_POLICY_LABELS[d.showAnswers]],
  ];
  return (
    <div className="rounded-2xl border border-navy-100 bg-white p-5 sm:p-6">
      <h3 className="text-lg font-bold [overflow-wrap:anywhere]">{d.title}</h3>
      <dl className="mt-4 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
        {facts.map(([k, v]) => <div key={k}><dt className="text-slate-600">{k}</dt><dd className="font-semibold text-navy-900 [overflow-wrap:anywhere]">{v}</dd></div>)}
      </dl>
      {d.instructions && <p className="mt-4 whitespace-pre-line text-sm text-slate-700"><span className="font-semibold text-navy-900">Instructions:</span> {d.instructions}</p>}
      <ul aria-label="Sections" className="mt-4 grid gap-2 border-t border-navy-50 pt-4 text-sm">
        {p.sections.map((s) => (
          <li key={s.name}><span className="font-semibold text-navy-900">{s.name}</span>: {count(s.questions, "question")}, +{s.marksPerQuestion} right, {s.negativeMarks ? `−${s.negativeMarks}` : "0"} wrong{s.blankMarks ? `, −${s.blankMarks} blank` : ""}</li>
        ))}
      </ul>
    </div>
  );
}

/** Upload → check → create a draft. Nothing is saved until "Create draft test", and only when the whole file is right. */
export function TestUploadFlow({ template, planId, previewAction, commitAction }: { template: string; /** The planned test this file is for. */ planId?: string; previewAction: Action; commitAction: Action }) {
  const [checked, check, checking] = useActionState(previewAction, {});
  const [saved, save, saving] = useActionState(commitAction, {});
  const p = checked.preview;
  // An error belongs to the file it was about, not to one checked afterwards.
  const failed = Boolean(p?.batchId) && saved.failed === p?.batchId;
  const badRows = p?.rows.filter((r) => !r.ok).length ?? 0;
  const problems = (p?.problems.length ?? 0) + badRows;
  const link = "inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-navy-800 underline-offset-4 hover:underline";

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <section aria-labelledby="step-template" className="max-w-3xl rounded-2xl border border-navy-100 bg-white p-5 sm:p-6">
        <h2 id="step-template" className="font-bold">1. Fill the template</h2>
        <p className="mt-1 text-sm text-slate-700">Each row is one question. Fill the test columns, such as its title and duration, in the first question&apos;s row only. The second sheet explains every column.</p>
        <div className="mt-2 flex flex-wrap items-center gap-x-5">
          <a href={template} download className={link}><Download className="h-4 w-4" aria-hidden /> Excel template</a>
          <a href={`${template}?format=csv`} download className={link}><Download className="h-4 w-4" aria-hidden /> CSV template</a>
        </div>
        <p className="mt-3 text-sm font-semibold text-navy-900">Full papers, with sections and marks already filled in:</p>
        <ul className="flex flex-wrap items-center gap-x-5">
          {PATTERN_KEYS.map((k) => (
            <li key={k}><a href={`${template}?pattern=${k}`} download className={link}><Download className="h-4 w-4" aria-hidden /> {PATTERNS[k].label}, {patternTotals(k).questions} questions</a></li>
          ))}
        </ul>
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
        {planId && <input type="hidden" name="plan" value={planId} />}
        {planId && <p className="text-sm text-slate-700">You can leave test_title, test_series and test_type blank: they come from the study plan. Fill opens_at with the date and time.</p>}
        <FileField label="Excel or CSV file" hint="One file makes one test: up to 300 questions and 2 MB." />
        <label className="flex min-h-11 items-center gap-3 text-sm font-medium text-navy-900">
          <input type="checkbox" name="createMissing" defaultChecked={p?.createMissing} className="h-5 w-5 accent-navy-900" /> Create missing chapters and topics
        </label>
        <div><Button type="submit" disabled={checking || saving} data-busy={checking ? "" : undefined}>{checking ? "Checking…" : "Check file"}</Button></div>
        {checked.error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-800">{checked.error}</p>}
      </form>

      {p && (
        <section aria-labelledby="preview-heading" className="grid grid-cols-[minmax(0,1fr)] gap-4">
          <div>
            <h2 id="preview-heading" className="text-xl font-bold [overflow-wrap:anywhere]">3. Check {p.fileName}</h2>
            <p role="status" className="mt-1 text-slate-700">
              {failed ? "This file wasn't saved." : p.batchId
                ? "No problems found. Create the draft, then check and publish it on the next page."
                : <span className="font-semibold text-red-800">{problems === 1 ? "1 problem" : `${problems} problems`} to fix. Correct the file and upload it again. Nothing has been saved.</span>}
            </p>
          </div>
          {p.ignored.length > 0 && <p className="rounded-lg bg-gold-50 p-3 text-sm text-navy-900">These columns aren&apos;t in the template and were ignored: <strong>{p.ignored.join(", ")}</strong>. Check their spelling.</p>}
          {p.problems.length > 0 && (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              <h3 className="flex items-center gap-2 font-bold"><AlertTriangle className="h-4 w-4" aria-hidden /> Problems with the test details</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 [overflow-wrap:anywhere]">{p.problems.map((x) => <li key={x}>{x}</li>)}</ul>
            </div>
          )}
          <Summary p={p} />
          {p.batchId && !failed && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                startTransition(() => save(fd));
              }}
            >
              <input type="hidden" name="batchId" value={p.batchId} />
              <Button type="submit" disabled={saving || checking} data-busy={saving ? "" : undefined}>{saving ? "Creating…" : "Create draft test"}</Button>
            </form>
          )}
          {failed && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-800">{saved.error}</p>}
          <ProblemRows rows={p.rows} />
          <ReadyRows rows={p.rows} title={p.batchId ? "Questions in this test" : "Rows without problems"} />
        </section>
      )}
    </div>
  );
}
