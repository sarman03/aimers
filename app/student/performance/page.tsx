import { AreaTable, StatTiles, pct } from "@/components/reports/area-table";
import { ScoreTimeline } from "@/components/reports/charts";
import { ResultsTable } from "@/components/reports/results-table";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { requireRole } from "@/lib/auth/session";
import { studentPerformance } from "@/lib/reports/student";

export const instant = false;

export default async function PerformancePage() {
  const user = await requireRole(["student"], "/student/performance");
  const p = await studentPerformance(user.id);
  return (
    <>
      <h1 className="text-3xl font-extrabold">Performance</h1>
      <p className="mt-2 text-slate-600">How you&rsquo;re doing across every test you&rsquo;ve finished.</p>
      {p.attempts === 0 ? (
        <div className="mt-6">
          <EmptyState title="No results yet" description="Finish a test and your scores, accuracy and progress appear here." action={<ButtonLink href="/student/tests">Go to tests</ButtonLink>} />
        </div>
      ) : (
        <>
          <div className="mt-6">
            <StatTiles items={[["Tests taken", String(p.testsTaken)], ["Average score", pct(p.averagePercent)], ["Best score", pct(p.bestPercent)], ["Latest score", pct(p.latestPercent)]]} />
          </div>

          <section aria-labelledby="over-time" className="mt-10">
            <h2 id="over-time" className="mb-3 text-xl font-bold">Score over time</h2>
            <ScoreTimeline points={p.timeline.map((t) => ({ id: t.attemptId, title: t.title, at: t.at, percent: t.percent }))} />
          </section>

          {p.weakest.length > 0 && (
            <section aria-labelledby="focus" className="mt-10">
              <h2 id="focus" className="text-xl font-bold">Chapters to work on</h2>
              <p className="mt-1 text-sm text-slate-600">Your lowest accuracy, among chapters where you&rsquo;ve answered at least 3 questions.</p>
              <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {p.weakest.map((c) => (
                  <li key={c.id} className="rounded-2xl border border-navy-100 bg-white p-4">
                    <p className="font-bold text-navy-900">{c.name}</p>
                    <p className="text-xs text-slate-600">{c.subject}</p>
                    <p className="mt-2 text-sm"><span className="text-xl font-extrabold tabular-nums text-navy-900">{pct(c.accuracy)}</span> <span className="text-slate-600">right of {c.answered} answered</span></p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div className="mt-10 grid gap-8 xl:grid-cols-2">
            <section aria-labelledby="subjects" className="min-w-0">
              <h2 id="subjects" className="mb-3 text-xl font-bold">By subject</h2>
              <AreaTable caption="Subject" rows={p.subjects} />
            </section>
            <section aria-labelledby="chapters" className="min-w-0">
              <h2 id="chapters" className="mb-3 text-xl font-bold">By chapter</h2>
              <AreaTable caption="Chapter" rows={p.chapters} showSubject />
            </section>
          </div>
          <p className="mt-3 text-xs text-slate-600">Accuracy is right answers out of questions answered; skipped questions don&rsquo;t count against it.</p>

          <section aria-labelledby="results" className="mt-10">
            <h2 id="results" className="mb-3 text-xl font-bold">Results</h2>
            <ResultsTable rows={p.results} href={(r) => `/student/attempts/${r.attemptId}`} caption="Your results" />
          </section>
        </>
      )}
    </>
  );
}
