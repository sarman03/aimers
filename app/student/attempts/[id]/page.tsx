import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { QuestionReview, TallyTable } from "@/components/exams/result-parts";
import { requireRole } from "@/lib/auth/session";
import { requestNow } from "@/lib/classes/status";
import { AttemptError } from "@/lib/exams/attempts";
import { resultView } from "@/lib/exams/views";
import { formatDateTime } from "@/lib/format";

export const instant = false;

function duration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m ? `${m} min ${s} s` : `${s} s`;
}

export default async function AttemptResultPage({ params }: PageProps<"/student/attempts/[id]">) {
  const { id } = await params;
  const user = await requireRole(["student"], `/student/attempts/${id}`);
  let r: Awaited<ReturnType<typeof resultView>>;
  try {
    r = await resultView(user.id, id, new Date(requestNow()));
  } catch (err) {
    if (err instanceof AttemptError && err.code === "not_found") notFound();
    throw err;
  }
  if ("inProgress" in r) redirect(`/exam/${id}`);
  const res = r.result;
  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-3 text-sm text-slate-600 [overflow-wrap:anywhere]">
        <Link href="/student/tests" className="font-semibold text-navy-800 underline-offset-4 hover:underline">Tests</Link> /{" "}
        <Link href={`/student/tests/${r.testId}`} className="font-semibold text-navy-800 underline-offset-4 hover:underline">{r.title}</Link> / Result
      </nav>
      <h1 className="text-3xl font-extrabold [overflow-wrap:anywhere]">{r.title}</h1>
      <p className="mt-1 text-sm text-slate-600">
        Attempt {r.attemptNo} · {r.status === "auto_submitted" ? "submitted when time ran out" : "submitted"} {formatDateTime(r.submittedAt)}
      </p>

      <section aria-labelledby="score" className="mt-6 grid gap-4 rounded-2xl bg-navy-900 p-6 text-white sm:grid-cols-[auto_1fr] sm:items-center sm:gap-8">
        <div>
          <h2 id="score" className="text-sm font-semibold uppercase tracking-wider text-gold-300">Your score</h2>
          <p className="mt-1 text-5xl font-extrabold tabular-nums">{res.score}<span className="text-2xl text-navy-200">/{res.maxScore}</span></p>
          <p className="mt-1 text-lg font-semibold tabular-nums">{res.percent}%</p>
          {res.passed !== null && (
            <p className={res.passed ? "mt-2 inline-flex rounded-full bg-emerald-600 px-3 py-0.5 text-sm font-bold" : "mt-2 inline-flex rounded-full bg-red-700 px-3 py-0.5 text-sm font-bold"}>
              {res.passed ? "Passed" : "Not passed"}{r.passingPercent != null && ` (pass mark ${r.passingPercent}%)`}
            </p>
          )}
        </div>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ["Right", res.correct],
            ["Wrong", res.incorrect],
            ["Not answered", res.unanswered],
            ["Time taken", duration(res.timeTakenSec)],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl bg-white/10 p-3">
              <dt className="text-xs font-semibold text-navy-100">{k}</dt>
              <dd className="mt-0.5 text-xl font-bold tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="mt-8 grid gap-6 xl:grid-cols-2">
        {r.sections.length > 1 && (
          <section aria-labelledby="by-section" className="min-w-0">
            <h2 id="by-section" className="mb-3 text-lg font-bold">By section</h2>
            <TallyTable caption="Section" rows={r.sections.map((s) => ({ label: s.name, t: s }))} />
          </section>
        )}
        <section aria-labelledby="by-subject" className="min-w-0">
          <h2 id="by-subject" className="mb-3 text-lg font-bold">By subject</h2>
          <TallyTable caption="Subject" rows={r.subjects.map((s) => ({ label: s.name, t: s }))} />
        </section>
        {r.chapters.length > 0 && (
          <section aria-labelledby="by-chapter" className="min-w-0">
            <h2 id="by-chapter" className="mb-3 text-lg font-bold">By chapter</h2>
            <TallyTable caption="Chapter" rows={r.chapters.map((c) => ({ label: c.name, sub: c.subject, t: c }))} />
          </section>
        )}
      </div>

      <section aria-labelledby="review" className="mt-10">
        <h2 id="review" className="text-lg font-bold">Question by question</h2>
        {r.policyNote && <p role="status" className="mt-2 rounded-xl border border-gold-300 bg-gold-50 p-4 text-sm font-semibold text-navy-900">{r.policyNote}</p>}
        <ol className="mt-4 grid gap-4">{r.questions.map((q) => <QuestionReview key={q.key} q={q} showAnswers={r.showAnswers} />)}</ol>
      </section>
    </>
  );
}
