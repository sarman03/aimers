import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Table, Td, Th } from "@/components/admin/table";
import { ActionButton } from "@/components/admin/students/action-button";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import type { AdminFormState } from "@/lib/admin/form-data";
import type { StaffTestDetail, StaffTestRow } from "@/lib/exams/builder";
import type { StaffResults } from "@/lib/exams/views";
import { AREA_TEXT, isArea, testsPath, type TestArea } from "@/lib/exams/area";
import { ANSWER_POLICY_LABELS } from "@/lib/exams/labels";
import { formatDateTime } from "@/lib/format";
import type { QuestionFormOptions } from "@/lib/questions/questions";
import { cn } from "@/lib/utils";
import { QuestionOps, RandomPickForm, SectionForm } from "./builder-parts";

type Action = (prev: AdminFormState, fd: FormData) => Promise<AdminFormState>;
export type TestActions = { saveTest: Action; section: Action; questionOp: Action; addQuestions: Action; randomPick: Action; testOp: Action };
export type TestStatus = StaffTestRow["status"];

export const STATUS_LABELS: Record<TestStatus, string> = { draft: "Draft", published: "Published", closed: "Closed" };
const STATUS_TONE: Record<TestStatus, string> = { draft: "bg-slate-100 text-slate-700", published: "bg-emerald-50 text-emerald-800", closed: "bg-navy-50 text-navy-800" };

export function TestStatusBadge({ status }: { status: TestStatus }) {
  return <span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold", STATUS_TONE[status])}>{STATUS_LABELS[status]}</span>;
}

/** Who a test is for. */
export function AreaBadge({ area }: { area: TestArea }) {
  return <span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ring-inset", area === "series" ? "bg-gold-50 text-gold-700 ring-gold-300" : "bg-navy-50 text-navy-800 ring-navy-200")}>{AREA_TEXT[area].who}</span>;
}

export function readStatus(v: string | string[] | undefined): TestStatus {
  return v === "draft" || v === "closed" ? v : "published";
}

/** Every test, or only those for one group of students. Unknown values mean every test. */
export const readWho = (v: string | string[] | undefined): TestArea | undefined => (isArea(v) ? v : undefined);

function listHref(base: string, status: TestStatus, who?: TestArea) {
  const q = new URLSearchParams({ ...(status !== "published" && { status }), ...(who && { who }) }).toString();
  return q ? `${base}?${q}` : base;
}

export function WhoFilter({ base, status, current }: { base: string; status: TestStatus; current?: TestArea }) {
  return (
    <nav aria-label="Who gets the test" className="mb-4 flex flex-wrap gap-2">
      {([undefined, "series", "course"] as const).map((who) => (
        <Link
          key={who ?? "all"}
          href={listHref(base, status, who)}
          aria-current={who === current ? "page" : undefined}
          className={cn("inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold", who === current ? "border-navy-900 bg-navy-900 text-white" : "border-navy-200 bg-white text-navy-900 hover:bg-navy-50")}
        >
          {who ? AREA_TEXT[who].who : "All tests"}
        </Link>
      ))}
    </nav>
  );
}

export function StatusTabs({ base, current, who }: { base: string; current: TestStatus; who?: TestArea }) {
  return (
    <nav aria-label="Test status" className="mb-4 flex flex-wrap gap-1 border-b border-navy-100">
      {(["published", "draft", "closed"] as const).map((s) => (
        <Link
          key={s}
          href={listHref(base, s, who)}
          aria-current={s === current ? "page" : undefined}
          className={cn(
            "-mb-px inline-flex min-h-11 items-center border-b-2 px-4 text-sm font-semibold",
            s === current ? "border-gold-500 text-navy-900" : "border-transparent text-slate-600 hover:text-navy-900",
          )}
        >
          {s === "draft" ? "Drafts" : STATUS_LABELS[s]}
        </Link>
      ))}
    </nav>
  );
}

function windowText(start: string | null, end: string | null): string {
  if (!start && !end) return "Any time";
  if (start && end) return `${formatDateTime(start)} – ${formatDateTime(end)}`;
  return start ? `From ${formatDateTime(start)}` : `Until ${formatDateTime(end!)}`;
}

export function TestsTable({ rows, base, status }: { rows: StaffTestRow[]; base: string; status: TestStatus }) {
  if (rows.length === 0) {
    const text = { draft: "No drafts. Start a new test to build one.", published: "No published tests.", closed: "No closed tests." }[status];
    return <EmptyState title="Nothing here" description={text} />;
  }
  return (
    <Table caption={`${STATUS_LABELS[status]} tests`} head={<><Th>Test</Th><Th>Who gets it</Th><Th>Questions</Th><Th>Window</Th><Th>Attempts</Th></>}>
      {rows.map((t) => (
        <tr key={t.id}>
          <Td className="max-w-md">
            <Link href={`${base}/${t.id}`} className="font-semibold text-navy-900 underline-offset-4 hover:underline [overflow-wrap:anywhere]">{t.title}</Link>
            <span className="mt-0.5 block text-xs text-slate-600">{t.typeLabel} · {t.durationMin} min</span>
          </Td>
          <Td className="text-sm">
            {[...(t.isFree ? ["Free for everyone"] : []), ...t.batches].join(", ") || "—"}
            {t.batches.length > 0 && <span className="mt-0.5 block text-xs text-slate-600">{AREA_TEXT[t.area].who}</span>}
          </Td>
          <Td className="tabular-nums">{t.questionCount}</Td>
          <Td className="text-sm">{windowText(t.windowStart, t.windowEnd)}</Td>
          <Td className="tabular-nums">{t.attempts > 0 ? <Link href={`${base}/${t.id}/results`} className="font-semibold text-navy-800 underline underline-offset-4">{t.attempts}</Link> : 0}</Td>
        </tr>
      ))}
    </Table>
  );
}

export function Breadcrumb({ role, current, test }: { role: "admin" | "teacher"; current: string; test?: { id: string; title: string } }) {
  const link = "font-semibold text-navy-800 underline-offset-4 hover:underline";
  const tests = testsPath(role);
  return (
    <nav aria-label="Breadcrumb" className="mb-3 text-sm text-slate-600 [overflow-wrap:anywhere]">
      <Link href={tests} className={link}>Tests</Link>
      {test && <> / <Link href={`${tests}/${test.id}`} className={link}>{test.title}</Link></>} / {current}
    </nav>
  );
}

/** Publish, close, release and the rest, depending on the test's state and who is looking. */
export function TestLifecycle({ t, base, action }: { t: StaffTestDetail; base: string; action: Action }) {
  const op = (name: string) => ({ id: t.id, op: name });
  const off = t.sections.filter((s) => s.targetQuestions && s.questions.length !== s.targetQuestions).map((s) => `${s.name} has ${s.questions.length} of ${s.targetQuestions} questions. `).join("");
  const manual = t.form.showAnswers === "manual" && !t.answersReleasedAt;
  return (
    <div className="flex flex-wrap items-start gap-2">
      {t.canManage && t.status === "draft" && (
        <ActionButton action={action} fields={op("publish")} confirmText={`Publish this test? ${off}Its questions are copied as they are now and ${t.area === "series" ? "everyone who has the series, and students of the courses that include it," : "students in its batches"} can see it.`}>Publish</ActionButton>
      )}
      {t.canManage && t.status === "published" && (
        <ActionButton action={action} fields={op("close")} confirmText="Close this test? Nobody can start it any more; attempts already running can finish.">Close test</ActionButton>
      )}
      {t.canManage && t.status === "closed" && <ActionButton action={action} fields={op("reopen")}>Reopen</ActionButton>}
      {t.canManage && t.status === "published" && t.attempts === 0 && <ActionButton action={action} fields={op("unpublish")}>Move back to draft</ActionButton>}
      {t.canManage && t.status !== "draft" && manual && (
        <ActionButton action={action} fields={op("release")} confirmText="Show correct answers and explanations to everyone who has taken this test?">Release answers</ActionButton>
      )}
      {t.status !== "draft" && <Link href={`${base}/${t.id}/results`} className={buttonClasses({ variant: "outline", size: "sm", className: "min-h-11" })}>Results ({t.attempts})</Link>}
      <ActionButton action={action} fields={op("duplicate")}>Duplicate</ActionButton>
      {t.canManage && t.attempts === 0 && (
        <ActionButton action={action} fields={op("delete")} tone="danger" confirmText="Delete this test for good?">Delete</ActionButton>
      )}
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-[13px] font-semibold text-slate-600">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium text-navy-900">{children}</dd>
    </div>
  );
}

export function TestFacts({ t }: { t: StaffTestDetail }) {
  const f = t.form;
  const answers = t.answersReleasedAt ? `Released ${formatDateTime(t.answersReleasedAt)}` : ANSWER_POLICY_LABELS[f.showAnswers as keyof typeof ANSWER_POLICY_LABELS];
  return (
    <dl className="grid gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:grid-cols-2 lg:grid-cols-4">
      <Fact label="Questions">{t.totals.questions} · {t.totals.maxScore} marks</Fact>
      <Fact label="Duration">{f.durationMin} minutes</Fact>
      <Fact label="Attempts allowed">{f.maxAttempts}</Fact>
      <Fact label="Pass mark">{f.passingPercent == null ? "None" : `${f.passingPercent}%`}</Fact>
      <Fact label={t.area === "series" ? "Test series" : "Batches"}>{[...(f.isFree ? ["Free for everyone"] : []), ...t.batchLabels].join(", ") || "None"}</Fact>
      <Fact label="Window">{windowText(f.windowStart ? `${f.windowStart}:00+05:30` : null, f.windowEnd ? `${f.windowEnd}:00+05:30` : null)}</Fact>
      <Fact label="Shuffling">{[f.shuffleQuestions && "Questions", f.shuffleOptions && "Options"].filter(Boolean).join(" and ") || "Off"}</Fact>
      <Fact label="Option E (skip)">{f.skipOption ? "Added to every question" : "Off"}</Fact>
      <Fact label="Answers shown">{answers}</Fact>
    </dl>
  );
}

/** Sections and their questions. In an editable draft each question can be moved, swapped or removed, and more can be added. */
export function TestSections({ t, base, actions, options, editable }: { t: StaffTestDetail; base: string; actions: TestActions; options: QuestionFormOptions | null; editable: boolean }) {
  // Question numbers run on across sections, as students see them.
  const offsets = t.sections.map((_, i) => t.sections.slice(0, i).reduce((m, s) => m + s.questions.length, 0));
  return (
    <div className="grid gap-8">
      {t.sections.map((s, si) => (
        <section key={s.key} aria-labelledby={`sec-${s.key}`} className="rounded-2xl border border-navy-100 bg-white p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 id={`sec-${s.key}`} className="text-lg font-bold">{s.name}</h3>
            <p className="text-sm text-slate-600">
              {s.targetQuestions ? `${s.questions.length} of ${s.targetQuestions} questions` : s.questions.length === 1 ? "1 question" : `${s.questions.length} questions`} · +{s.marksPerQuestion} for right{s.negativeMarks ? `, −${s.negativeMarks} for wrong` : ", no negative marking"}{s.blankMarks ? `, −${s.blankMarks} for blank` : ""}
            </p>
          </div>
          {editable && (
            <details className="mt-3 rounded-xl border border-navy-100 p-3">
              <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-navy-900">Section name and marking</summary>
              <div className="mt-2"><SectionForm action={actions.section} testId={t.id} section={s} canRemove={t.sections.length > 1} /></div>
            </details>
          )}
          {s.questions.length === 0 ? (
            <p className="mt-4 text-sm text-slate-600">No questions yet.</p>
          ) : (
            <ol className="mt-4 divide-y divide-navy-100">
              {s.questions.map((q, i) => {
                const n = offsets[si] + i + 1;
                return (
                  <li key={q.key} className="flex flex-wrap items-start gap-3 py-3 sm:flex-nowrap">
                    <span className="w-8 shrink-0 pt-0.5 text-sm font-bold tabular-nums text-slate-600">{n}.</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-navy-900 [overflow-wrap:anywhere]">{q.excerpt}</p>
                      <p className="mt-0.5 text-xs text-slate-600">{[q.subject, q.chapter, q.difficulty, q.version ? `v${q.version}` : ""].filter(Boolean).join(" · ")}</p>
                      {q.problem && <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-red-700"><AlertTriangle className="h-3.5 w-3.5" aria-hidden /> {q.problem}</p>}
                    </div>
                    {editable && <QuestionOps action={actions.questionOp} testId={t.id} sectionKey={s.key} itemKey={q.key} number={n} first={i === 0} last={i === s.questions.length - 1} />}
                  </li>
                );
              })}
            </ol>
          )}
          {editable && options && (
            <div className="mt-4 grid gap-4 border-t border-navy-100 pt-4">
              <div className="flex flex-wrap items-center gap-3">
                <Link href={`${base}/${t.id}/write?section=${s.key}`} className={buttonClasses({ size: "sm", className: "min-h-11" })}>Type new questions</Link>
                <Link href={`${base}/${t.id}/add?section=${s.key}`} className={buttonClasses({ variant: "outline", size: "sm", className: "min-h-11" })}>Choose from question bank</Link>
                <span className="text-sm text-slate-600">or pick at random:</span>
              </div>
              <RandomPickForm action={actions.randomPick} testId={t.id} sectionKey={s.key} options={options} />
            </div>
          )}
        </section>
      ))}
      {editable && (
        <section aria-labelledby="add-section" className="rounded-2xl border border-dashed border-navy-200 p-5">
          <h3 id="add-section" className="mb-3 text-lg font-bold">Add a section</h3>
          <SectionForm action={actions.section} testId={t.id} />
        </section>
      )}
    </div>
  );
}

function duration(sec: number | null): string {
  if (sec == null) return "—";
  const m = Math.floor(sec / 60);
  return `${m}:${String(sec % 60).padStart(2, "0")}`;
}

const ATTEMPT_STATUS: Record<string, string> = { in_progress: "In progress", submitted: "Submitted", auto_submitted: "Time ran out" };

export function ResultsView({ r }: { r: StaffResults }) {
  const tiles = [
    ["Finished", String(r.stats.attempted)],
    ["In progress", String(r.stats.inProgress)],
    ["Average", r.stats.average == null ? "—" : `${r.stats.average} / ${r.test.maxScore}`],
    ["Highest", r.stats.highest == null ? "—" : `${r.stats.highest} / ${r.test.maxScore}`],
    ["Lowest", r.stats.lowest == null ? "—" : `${r.stats.lowest} / ${r.test.maxScore}`],
  ];
  return (
    <>
      <dl className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {tiles.map(([label, value]) => (
          <div key={label} className="rounded-2xl border border-navy-100 bg-white p-4">
            <dt className="text-[13px] font-semibold text-slate-600">{label}</dt>
            <dd className="mt-1 text-xl font-extrabold tabular-nums text-navy-900">{value}</dd>
          </div>
        ))}
      </dl>
      {r.rows.length === 0 ? (
        <EmptyState title="No attempts yet" description="Results appear here as students finish." />
      ) : (
        <Table caption="Attempts" head={<><Th>Student</Th><Th>Batch</Th><Th>Attempt</Th><Th>Score</Th><Th>Time taken</Th><Th>Submitted</Th></>}>
          {r.rows.map((a) => (
            <tr key={a.attemptId}>
              <Td>
                <span className="font-semibold text-navy-900">{a.student}</span>
                <span className="block text-xs text-slate-600 [overflow-wrap:anywhere]">{a.email}</span>
              </Td>
              <Td className="text-sm">{a.batch || "—"}</Td>
              <Td className="tabular-nums">#{a.attemptNo}</Td>
              <Td className="whitespace-nowrap tabular-nums">
                {a.score == null ? <span className="text-slate-600">{ATTEMPT_STATUS[a.status]}</span> : <>{a.score} <span className="text-slate-600">({a.percent}%)</span></>}
              </Td>
              <Td className="tabular-nums">{duration(a.timeTakenSec)}</Td>
              <Td className="whitespace-nowrap text-sm">{a.submittedAt ? <>{formatDateTime(a.submittedAt)}{a.status === "auto_submitted" && <span className="block text-xs text-slate-600">Time ran out</span>}</> : "—"}</Td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}
