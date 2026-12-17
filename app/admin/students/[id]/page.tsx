import Link from "next/link";
import { notFound } from "next/navigation";
import { Flash } from "@/components/admin/flash";
import { PaymentsTable } from "@/components/admin/payments/payments-table";
import { StatusPill } from "@/components/admin/table";
import { ActionButton } from "@/components/admin/students/action-button";
import { EnrolmentCard } from "@/components/admin/students/enrolment-card";
import { GrantForm } from "@/components/admin/students/grant-form";
import { ButtonLink } from "@/components/ui/button";
import { batchOptions } from "@/lib/admin/catalog/batches";
import { listPaymentsAdmin } from "@/lib/admin/payments/payments";
import { getStudentAdmin, siblingBatchOptions } from "@/lib/admin/students/students";
import { todayInIndia } from "@/lib/auth/age";
import { requireRole } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import { ResultsTable } from "@/components/reports/results-table";
import { pct } from "@/components/reports/area-table";
import { studentPerformance } from "@/lib/reports/student";
import { recordConsentAction, setStudentStatusAction } from "../actions";

export const instant = false;

export default async function StudentPage({ params, searchParams }: PageProps<"/admin/students/[id]">) {
  const { id } = await params;
  await requireRole(["admin"], `/admin/students/${id}`);
  const s = await getStudentAdmin(id);
  if (!s) notFound();
  const courseIds = [...new Set(s.enrolments.map((e) => e.courseId))];
  const [payments, allBatches, siblings, performance] = await Promise.all([
    listPaymentsAdmin({ status: "all", studentId: id }),
    batchOptions(),
    Promise.all(courseIds.map(async (c) => [c, await siblingBatchOptions(c)] as const)),
    studentPerformance(id),
  ]);
  const siblingMap = new Map(siblings);
  const today = todayInIndia();
  const suspended = s.status === "suspended";
  const details: [string, string][] = [
    ["Email", s.email],
    ["Mobile", s.mobile || "—"],
    ["City", [s.city, s.state].filter(Boolean).join(", ") || "—"],
    ["Qualification", s.qualification || "—"],
    ["Target exam", s.targetExam || "—"],
    ["Date of birth", s.dateOfBirth ? formatDate(s.dateOfBirth) : "—"],
    ["Joined", formatDate(s.joined)],
  ];
  return (
    <>
      <Flash searchParams={searchParams} />
      <nav aria-label="Breadcrumb" className="text-sm text-slate-600">
        <Link href="/admin/students" className="font-semibold text-navy-800 underline-offset-4 hover:underline">Students</Link> / {s.name || s.email}
      </nav>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-extrabold">{s.name || s.email}</h1>
          <StatusPill on={!suspended} onLabel="Active account" offLabel="Suspended" />
        </div>
        <ActionButton
          action={setStudentStatusAction}
          fields={{ id: s.id, status: suspended ? "active" : "suspended" }}
          tone={suspended ? "default" : "danger"}
          confirmText={suspended ? undefined : `Suspend ${s.name}'s account? They are signed out and can't log in until you reactivate it.`}
        >
          {suspended ? "Reactivate account" : "Suspend account"}
        </ActionButton>
      </div>

      <dl className="mt-6 grid gap-x-6 gap-y-3 rounded-2xl border border-navy-100 bg-white p-5 sm:grid-cols-2 lg:grid-cols-3">
        {details.map(([k, v]) => (
          <div key={k}><dt className="text-sm text-slate-600">{k}</dt><dd className="font-semibold text-navy-900 [overflow-wrap:anywhere]">{v}</dd></div>
        ))}
        {(s.guardianName || s.guardianEmail) && (
          <div className="sm:col-span-2 lg:col-span-3">
            <dt className="text-sm text-slate-600">Parent or guardian</dt>
            <dd className="font-semibold text-navy-900 [overflow-wrap:anywhere]">
              {s.guardianName} {s.guardianEmail && <span className="font-normal">({s.guardianEmail})</span>}
              <span className="mt-1 block text-sm font-normal">
                {s.guardianConsentAt ? `Consent given on ${formatDate(s.guardianConsentAt)}.` : s.needsConsent ? "Consent not given yet. The student can't buy courses." : "Consent not needed (18 or over)."}
              </span>
            </dd>
            {s.needsConsent && (
              <div className="mt-2">
                <ActionButton action={recordConsentAction} fields={{ id: s.id }} confirmText="Record that the guardian has given consent (for example by phone or in person)?">
                  Record guardian consent
                </ActionButton>
              </div>
            )}
          </div>
        )}
      </dl>

      <section aria-labelledby="enrolments" className="mt-10">
        <h2 id="enrolments" className="text-xl font-bold">Courses</h2>
        {s.enrolments.length === 0 ? (
          <p className="mt-3 text-sm text-slate-600">Not enrolled in any course yet.</p>
        ) : (
          <div className="mt-4 grid gap-4">
            {s.enrolments.map((e) => (
              <EnrolmentCard key={e.id} e={{ ...e, validUntilDay: todayInIndia(new Date(e.validUntil)) }} batches={siblingMap.get(e.courseId) ?? []} today={today} />
            ))}
          </div>
        )}
        <h3 className="mt-8 text-base font-bold">Give free access</h3>
        <p className="mt-1 text-sm text-slate-600">For scholarships or replacements. For a paid enrolment, record the payment instead so a receipt is created.</p>
        <div className="mt-3"><GrantForm studentId={s.id} batches={allBatches} /></div>
      </section>

      <section aria-labelledby="payments" className="mt-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="payments" className="text-xl font-bold">Payments</h2>
          <ButtonLink href={`/admin/payments/new?email=${encodeURIComponent(s.email)}`} variant="outline">Record offline payment</ButtonLink>
        </div>
        <div className="mt-4">
          {payments.rows.length === 0 ? <p className="text-sm text-slate-600">No payments yet.</p> : <PaymentsTable rows={payments.rows} caption={`Payments by ${s.name}`} showStudent={false} />}
        </div>
      </section>

      <section aria-labelledby="results" className="mt-10">
        <h2 id="results" className="text-xl font-bold">Test results</h2>
        {performance.attempts === 0 ? (
          <p className="mt-2 text-sm text-slate-600">No finished tests yet.</p>
        ) : (
          <>
            <p className="mt-1 text-sm text-slate-600">
              {performance.testsTaken === 1 ? "1 test" : `${performance.testsTaken} tests`} · average {pct(performance.averagePercent)} · best {pct(performance.bestPercent)}
            </p>
            <div className="mt-4"><ResultsTable rows={performance.results} href={(r) => `/admin/tests/${r.testId}/results`} caption={`Test results for ${s.name}`} /></div>
          </>
        )}
      </section>
    </>
  );
}
