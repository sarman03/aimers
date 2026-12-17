import Link from "next/link";
import { notFound } from "next/navigation";
import { Flash } from "@/components/admin/flash";
import { ActionButton } from "@/components/admin/students/action-button";
import { QuestionForm } from "@/components/questions/question-form";
import { QuestionPreview } from "@/components/questions/question-preview";
import { requireRole } from "@/lib/auth/session";
import { formatDate, formatDateTime } from "@/lib/format";
import { getQuestion, questionFormOptions, questionHistory } from "@/lib/questions/questions";
import { archiveQuestionAction, deleteQuestionAction, saveQuestionAction } from "../actions";

export const instant = false;

export default async function QuestionPage({ params, searchParams }: PageProps<"/teacher/questions/[id]">) {
  const { id } = await params;
  const user = await requireRole(["teacher"], `/teacher/questions/${id}`);
  const actor = { id: user.id, role: user.role };
  const q = await getQuestion(actor, id);
  if (!q) notFound();
  const [options, history] = await Promise.all([questionFormOptions(actor), questionHistory(id)]);
  const classification = [q.labels.exam, q.labels.subject, q.labels.chapter, q.labels.topic].filter(Boolean).join(" › ");
  return (
    <>
      <Flash searchParams={searchParams} />
      <nav aria-label="Breadcrumb" className="text-sm text-slate-600">
        <Link href="/teacher/questions" className="font-semibold text-navy-800 underline-offset-4 hover:underline">Question bank</Link> / Question
      </nav>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-extrabold">Question</h1>
        <span className="rounded-full bg-navy-50 px-2.5 py-0.5 text-sm font-bold text-navy-800">Version {q.version}</span>
        {q.isArchived && <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-sm font-bold text-slate-700">Archived</span>}
      </div>
      <p className="mt-2 text-sm text-slate-600">{classification} · by {q.author}, {formatDate(q.createdAt)}{q.version > 1 && <> · last edited {formatDateTime(q.updatedAt)}</>}</p>

      <div className="mt-8 grid gap-10 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-labelledby="edit">
          <h2 id="edit" className="mb-3 text-xl font-bold">Edit</h2>
          <QuestionForm action={saveQuestionAction} initial={q} options={options} />
        </section>
        <div className="grid content-start gap-10">
          <section aria-labelledby="preview">
            <h2 id="preview" className="mb-3 text-xl font-bold">Preview</h2>
            <QuestionPreview text={q.text} image={q.image} options={q.options.map((o) => ({ ...o, correct: o.id === q.correctOptionId }))} explanation={q.explanation} />
          </section>
          <section aria-labelledby="history">
            <h2 id="history" className="mb-3 text-xl font-bold">Earlier versions</h2>
            {history.length === 0 ? (
              <p className="text-sm text-slate-600">None yet. Each saved change keeps the previous version here.</p>
            ) : (
              <ul className="grid gap-2">
                {history.map((h) => (
                  <li key={h.version}>
                    <details className="rounded-xl border border-navy-100 bg-white">
                      <summary className="flex min-h-11 cursor-pointer items-center px-4 text-sm font-semibold text-navy-900">
                        Version {h.version} <span className="ml-2 font-normal text-slate-600">replaced {formatDateTime(h.at)} by {h.editedBy}</span>
                      </summary>
                      <div className="p-3 pt-0"><QuestionPreview text={h.text} image={null} options={h.options} /></div>
                    </details>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {q.canDelete && (
            <section aria-labelledby="manage">
              <h2 id="manage" className="text-xl font-bold">Archive or delete</h2>
              <p className="mt-1 text-sm text-slate-600">Archived questions stay out of the list and new tests, and can be restored. A question used in a test is archived instead of deleted.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <ActionButton action={archiveQuestionAction} fields={{ id: q.id, archive: q.isArchived ? "0" : "1" }}>{q.isArchived ? "Restore question" : "Archive question"}</ActionButton>
                <ActionButton action={deleteQuestionAction} fields={{ id: q.id }} tone="danger" confirmText="Delete this question and its earlier versions for good?">Delete question</ActionButton>
              </div>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
