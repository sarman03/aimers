import Link from "next/link";
import { notFound } from "next/navigation";
import { StartButton } from "@/components/exams/start-button";
import { STATE_LABELS, windowLine } from "@/components/exams/student-tests";
import { Badge } from "@/components/ui/badge";
import { requireRole } from "@/lib/auth/session";
import { requestNow } from "@/lib/classes/status";
import { testIntro } from "@/lib/exams/views";
import { formatDateTime } from "@/lib/format";
import { startTestAction } from "../actions";

export const instant = false;

const NOTICES: Record<string, string> = {
  forbidden: "This test is for students enrolled in its batch, and your access may have ended.",
  closed: "This test has been closed.",
  not_open: "This test hasn't opened yet.",
  ended: "The window for this test has ended.",
  no_attempts_left: "You've used all your attempts for this test.",
  not_found: "This test isn't available.",
};

const ATTEMPT_STATUS: Record<string, string> = { in_progress: "In progress", submitted: "Submitted", auto_submitted: "Submitted when time ran out" };

export default async function TestIntroPage({ params, searchParams }: PageProps<"/student/tests/[id]">) {
  const { id } = await params;
  const user = await requireRole(["student"], `/student/tests/${id}`);
  const t = await testIntro(user.id, id, new Date(requestNow()));
  if (!t) notFound();
  const sp = await searchParams;
  const notice = typeof sp.notice === "string" ? NOTICES[sp.notice] : undefined;
  const when = windowLine(t);
  const resuming = t.state === "in_progress";
  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-3 text-sm text-slate-600">
        <Link href="/student/tests" className="font-semibold text-navy-800 underline-offset-4 hover:underline">Tests</Link> / {t.typeLabel}
      </nav>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-extrabold [overflow-wrap:anywhere]">{t.title}</h1>
        <Badge tone={t.state === "open" || resuming ? "green" : "navy"}>{STATE_LABELS[t.state]}</Badge>
      </div>
      {notice && <p role="status" className="mt-4 rounded-xl border border-gold-300 bg-gold-50 p-4 text-sm font-semibold text-navy-900">{notice}</p>}

      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid content-start gap-6">
          <dl className="grid grid-cols-2 gap-4 rounded-2xl border border-navy-100 bg-white p-5 sm:grid-cols-4">
            {[
              ["Questions", String(t.questions)],
              ["Time", `${t.durationMin} min`],
              ["Total marks", String(t.maxScore)],
              ["Attempts", `${t.attemptsUsed} of ${t.maxAttempts} used`],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-[13px] font-semibold text-slate-600">{k}</dt>
                <dd className="mt-0.5 font-bold text-navy-900">{v}</dd>
              </div>
            ))}
          </dl>
          {when && <p className="text-sm text-slate-700"><span className="font-semibold">Window:</span> {when}. If you start late, you get only the time left in the window.</p>}

          <section aria-labelledby="marking">
            <h2 id="marking" className="text-lg font-bold">Marking</h2>
            <ul className="mt-2 grid gap-2">
              {t.sections.map((s) => (
                <li key={s.name} className="rounded-xl border border-navy-100 bg-white p-3 text-sm">
                  <span className="font-semibold text-navy-900">{s.name}</span>: {s.count} questions, +{s.marksPerQuestion} for each right answer
                  {s.negativeMarks ? `, −${s.negativeMarks} for each wrong answer` : ", no marks lost for wrong answers"}. {s.blankMarks ? `You lose ${s.blankMarks} for each question left blank.` : "Unanswered questions score 0."}
                </li>
              ))}
            </ul>
            {t.skipOption && <p className="mt-3 text-sm text-slate-700"><span className="font-semibold text-navy-900">Option E</span> means &ldquo;I don&rsquo;t know&rdquo;. It scores 0 and never counts as a wrong answer.</p>}
          </section>

          <section aria-labelledby="instructions">
            <h2 id="instructions" className="text-lg font-bold">Before you start</h2>
            {t.instructions && <p className="mt-2 whitespace-pre-line text-slate-700">{t.instructions}</p>}
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-slate-700">
              <li>The timer starts when you press Start and keeps running if you close the page.</li>
              <li>Each answer saves as soon as you choose it. If your connection drops, answers are kept on this device and sent when it comes back.</li>
              <li>Use the palette to jump between questions, and Mark for review to come back to one later.</li>
              <li>The test submits itself when time runs out. You can&rsquo;t change answers after submitting.</li>
            </ul>
          </section>

          <div>
            {t.canStart ? (
              <form action={startTestAction}>
                <input type="hidden" name="testId" value={t.id} />
                <StartButton>{resuming ? "Resume test" : t.attemptsUsed ? "Start another attempt" : "Start test"}</StartButton>
              </form>
            ) : (
              t.blockedReason && <p className="rounded-xl bg-slate-100 p-4 text-sm font-semibold text-navy-900">{t.blockedReason}</p>
            )}
          </div>
        </div>

        <section aria-labelledby="my-attempts" className="content-start">
          <h2 id="my-attempts" className="text-lg font-bold">Your attempts</h2>
          {t.attempts.length === 0 ? (
            <p className="mt-2 text-sm text-slate-600">None yet.</p>
          ) : (
            <ul className="mt-3 grid gap-2">
              {t.attempts.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-navy-100 bg-white p-3 text-sm">
                  <span>
                    <span className="font-semibold text-navy-900">Attempt {a.attemptNo}</span>
                    <span className="block text-xs text-slate-600">{ATTEMPT_STATUS[a.status]}{a.submittedAt ? ` · ${formatDateTime(a.submittedAt)}` : ""}</span>
                  </span>
                  {a.score != null ? (
                    <Link href={`/student/attempts/${a.id}`} className="inline-flex min-h-11 items-center font-semibold text-navy-800 underline underline-offset-4">
                      {a.score}/{a.maxScore} · {a.percent}%<span className="sr-only">, view result</span>
                    </Link>
                  ) : (
                    <Link href={`/exam/${a.id}`} className="inline-flex min-h-11 items-center font-semibold text-navy-800 underline underline-offset-4">Resume</Link>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
