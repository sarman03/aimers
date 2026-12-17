import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/admin/page-header";
import { Table, Td, Th } from "@/components/admin/table";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import type { Actor } from "@/lib/admin/actor";
import { requireRole } from "@/lib/auth/session";
import { requestNow } from "@/lib/classes/status";
import { formatDate } from "@/lib/format";
import { batchReport, readReportOptions, reportBatches } from "@/lib/reports/batch";
import { AreaTable, StatTiles, pct } from "./area-table";
import { DistributionChart } from "./charts";

type Role = "admin" | "teacher";
type SP = Promise<Record<string, string | string[] | undefined>>;
const link = "font-semibold text-navy-800 underline-offset-4 hover:underline";

async function staff(role: Role, path: string): Promise<Actor> {
  const user = await requireRole([role], path);
  return { id: user.id, role: user.role };
}

export async function ReportsListPage({ role, base }: { role: Role; base: string }) {
  const actor = await staff(role, base);
  const rows = await reportBatches(actor);
  return (
    <>
      <PageHeader
        title="Reports"
        description={role === "admin" ? "How each batch is doing in tests: results by test, subject and chapter, and who needs attention." : "How your batches are doing in tests: results by test, subject and chapter, and who needs attention."}
      />
      {rows.length === 0 ? (
        <EmptyState title="No batches" description={role === "admin" ? "Create a course and batch first." : "The admin assigns your batches."} />
      ) : (
        <Table caption="Batches" head={<><Th>Batch</Th><Th>Students</Th><Th>Tests</Th></>}>
          {rows.map((b) => (
            <tr key={b.id}>
              <Td><Link href={`${base}/${b.id}`} className={`${link} [overflow-wrap:anywhere]`}>{b.label}</Link></Td>
              <Td className="tabular-nums">{b.students}</Td>
              <Td className="tabular-nums">{b.tests}</Td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}

export async function BatchReportPage({ role, base, testsBase, params, searchParams }: {
  role: Role; base: string; testsBase: string; params: Promise<{ batchId: string }>; searchParams: SP;
}) {
  const { batchId } = await params;
  const actor = await staff(role, `${base}/${batchId}`);
  const sp = await searchParams;
  const options = readReportOptions(sp);
  const r = await batchReport(actor, batchId, options, new Date(requestNow()));
  if (!r) notFound();
  const chosen = r.tests.find((t) => t.id === sp.test) ?? r.tests.at(-1);
  const query = (extra: Record<string, string>) => `?${new URLSearchParams({ n: String(options.lastN), below: String(options.below), ...extra })}`;
  const attempted = r.tests.reduce((n, t) => n + t.attempted, 0);
  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-3 text-sm text-slate-600 [overflow-wrap:anywhere]">
        <Link href={base} className={link}>Reports</Link> / Batch
      </nav>
      <PageHeader
        title={r.batch.label}
        description="Batch figures use each student's first attempt at a test, so retakes don't lift the average."
        action={r.tests.length > 0 || r.attendance.classes > 0 ? <a href={`${base}/${batchId}/export`} className={buttonClasses({ variant: "outline" })} download>Download CSV</a> : undefined}
      />
      <StatTiles items={[["Students", String(r.students.length)], ["Tests", String(r.tests.length)], ["Attempts counted", String(attempted)], ["Need attention", String(r.needsAttention.length)]]} />

      <section aria-labelledby="attention" className="mt-10">
        <h2 id="attention" className="text-xl font-bold">Needs attention</h2>
        <form method="get" className="mt-3 flex flex-wrap items-end gap-3 rounded-2xl border border-navy-100 bg-white p-4" aria-label="Needs attention settings">
          <div>
            <label htmlFor="na-below" className="text-sm font-semibold text-navy-900">Average below (%)</label>
            <input id="na-below" name="below" type="number" min={0} max={100} defaultValue={options.below} className="mt-1.5 block min-h-11 w-28 rounded-lg border border-navy-200 px-3 text-navy-900" />
          </div>
          <div>
            <label htmlFor="na-n" className="text-sm font-semibold text-navy-900">Across the last</label>
            <select id="na-n" name="n" defaultValue={String(options.lastN)} className="mt-1.5 block min-h-11 rounded-lg border border-navy-200 bg-white px-3 text-navy-900">
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n === 1 ? "1 test" : `${n} tests`}</option>)}
            </select>
          </div>
          {chosen && <input type="hidden" name="test" value={chosen.id} />}
          <button type="submit" className={buttonClasses({ variant: "secondary" })}>Update</button>
        </form>
        <p className="mt-2 text-sm text-slate-600">
          {r.attentionTests.length ? <>Looking at: {r.attentionTests.map((t) => t.title).join(", ")}. </> : null}
          A missed test counts as 0% once it is closed or its window has ended.
        </p>
        {r.needsAttention.length === 0 ? (
          <p className="mt-3 rounded-xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">
            {r.attentionTests.length ? `Nobody is averaging below ${options.below}%.` : "No tests have opened for this batch yet."}
          </p>
        ) : (
          <div className="mt-3">
            <Table caption="Students who need attention" head={<><Th>Student</Th><Th>Average</Th><Th>Tests counted</Th><Th>Missed</Th></>}>
              {r.needsAttention.map((n) => (
                <tr key={n.studentId}>
                  <Td><span className="font-semibold text-navy-900">{n.name}</span><span className="block text-xs text-slate-600 [overflow-wrap:anywhere]">{n.email}</span></Td>
                  <Td className="font-bold tabular-nums text-red-800">{n.average}%</Td>
                  <Td className="tabular-nums">{n.counted}</Td>
                  <Td className="tabular-nums">{n.missed}</Td>
                </tr>
              ))}
            </Table>
          </div>
        )}
      </section>

      <section aria-labelledby="tests" className="mt-10">
        <h2 id="tests" className="mb-3 text-xl font-bold">Tests</h2>
        {r.tests.length === 0 ? (
          <EmptyState title="No tests yet" description="Published tests for this batch appear here." />
        ) : (
          <>
            <Table caption="Tests" head={<><Th>Test</Th><Th>Attempted</Th><Th>Average</Th><Th>Highest</Th><Th>Lowest</Th><Th><span className="sr-only">Distribution</span></Th></>}>
              {[...r.tests].reverse().map((t) => (
                <tr key={t.id}>
                  <Td className="max-w-sm">
                    <Link href={`${testsBase}/${t.id}/results`} className={`${link} [overflow-wrap:anywhere]`}>{t.title}</Link>
                    <span className="block text-xs text-slate-600">{formatDate(t.at)} · {t.questions} questions · {t.maxScore} marks{t.status === "closed" ? " · closed" : ""}</span>
                  </Td>
                  <Td className="tabular-nums">{t.attempted} of {t.eligible}</Td>
                  <Td className="tabular-nums">{pct(t.averagePercent)}</Td>
                  <Td className="tabular-nums">{pct(t.highestPercent)}</Td>
                  <Td className="tabular-nums">{pct(t.lowestPercent)}</Td>
                  <Td>
                    {t.id === chosen?.id ? (
                      <span className="text-xs font-semibold text-slate-600">Shown below</span>
                    ) : (
                      <Link href={`${query({ test: t.id })}#distribution`} className="inline-flex min-h-11 items-center text-sm font-semibold text-navy-800 underline underline-offset-4">
                        Distribution<span className="sr-only"> of {t.title}</span>
                      </Link>
                    )}
                  </Td>
                </tr>
              ))}
            </Table>
            {chosen && (
              <div id="distribution" className="mt-6 scroll-mt-24">
                <h3 className="mb-2 font-bold">Score distribution: {chosen.title}</h3>
                <DistributionChart buckets={chosen.distribution} caption={`Score distribution for ${chosen.title}`} />
              </div>
            )}
          </>
        )}
      </section>

      <div className="mt-10 grid gap-8 xl:grid-cols-2">
        <section aria-labelledby="subjects" className="min-w-0">
          <h2 id="subjects" className="mb-3 text-xl font-bold">By subject</h2>
          <AreaTable caption="Subject" rows={r.subjects} />
        </section>
        <section aria-labelledby="chapters" className="min-w-0">
          <h2 id="chapters" className="mb-3 text-xl font-bold">By chapter</h2>
          <AreaTable caption="Chapter" rows={r.chapters} showSubject />
        </section>
      </div>
      <p className="mt-3 text-xs text-slate-600">Accuracy is right answers out of questions answered; skipped questions don&rsquo;t count against it.</p>

      <section aria-labelledby="attendance" className="mt-10">
        <h2 id="attendance" className="text-xl font-bold">Class attendance</h2>
        {r.attendance.classes === 0 ? (
          <p className="mt-1 text-sm text-slate-600">No attendance saved for this batch&rsquo;s live classes yet. Take it from each class after it starts.</p>
        ) : (
          <>
            <p className="mb-3 mt-1 text-sm text-slate-600">
              Over {r.attendance.classes} {r.attendance.classes === 1 ? "class" : "classes"} with attendance saved. Late counts as attended.
            </p>
            <Table caption="Each student's attendance at live classes" head={<><Th>Student</Th><Th>Present</Th><Th>Late</Th><Th>Absent</Th><Th>Attendance</Th></>}>
              {r.attendance.rows.map(({ student, summary }) => (
                <tr key={student.id}>
                  <Td className="whitespace-nowrap">
                    <span className="font-semibold text-navy-900">{student.name}</span>
                    {student.status !== "Active" && <span className="ml-2 text-xs text-slate-600">{student.status}</span>}
                  </Td>
                  <Td className="tabular-nums">{summary?.present ?? "—"}</Td>
                  <Td className="tabular-nums">{summary?.late ?? "—"}</Td>
                  <Td className="tabular-nums">{summary?.absent ?? "—"}</Td>
                  <Td className="font-bold tabular-nums">{pct(summary?.rate ?? null)}</Td>
                </tr>
              ))}
            </Table>
          </>
        )}
      </section>

      {r.tests.length > 0 && r.students.length > 0 && (
        <section aria-labelledby="students" className="mt-10">
          <h2 id="students" className="mb-3 text-xl font-bold">Students</h2>
          <Table caption="Each student's first-attempt score at each test" head={<><Th>Student</Th>{r.tests.map((t) => <Th key={t.id} className="max-w-32">{t.title}</Th>)}<Th>Average</Th></>}>
            {r.matrix.map((m) => (
              <tr key={m.student.id}>
                <Td className="whitespace-nowrap">
                  <span className="font-semibold text-navy-900">{m.student.name}</span>
                  {m.student.status !== "Active" && <span className="ml-2 text-xs text-slate-600">{m.student.status}</span>}
                </Td>
                {m.percents.map((p, i) => <Td key={r.tests[i].id} className="tabular-nums">{p === null ? <span className="text-slate-500">—</span> : `${p}%`}</Td>)}
                <Td className="font-bold tabular-nums">{pct(m.average)}</Td>
              </tr>
            ))}
          </Table>
        </section>
      )}
    </>
  );
}
