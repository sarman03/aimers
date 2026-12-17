import { NextResponse } from "next/server";
import type { Role } from "@/lib/auth/roles";
import { todayInIndia } from "@/lib/auth/age";
import { getCurrentUser } from "@/lib/auth/session";
import { toCsv } from "@/lib/csv";
import { testResultsForStaff } from "@/lib/exams/views";
import { batchCsv, batchReport, readReportOptions } from "./batch";

const csvResponse = (body: string, name: string) =>
  new Response(body, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${name}"`, "cache-control": "no-store" } });

async function staffUser(req: Request, role: Role, next: string) {
  const user = await getCurrentUser();
  if (!user) return { error: NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(next)}`, new URL(req.url).origin), 303) };
  if (user.role !== role) return { error: new Response("Forbidden", { status: 403 }) };
  return { actor: { id: user.id, role: user.role } };
}

/** GET …/reports/<batch>/export: one row per student, one column per test. */
export async function batchExportResponse(req: Request, role: Role, batchId: string): Promise<Response> {
  const s = await staffUser(req, role, `/${role}/reports/${batchId}`);
  if (s.error) return s.error;
  const r = await batchReport(s.actor, batchId, readReportOptions({}));
  if (!r) return new Response("Not found", { status: 404 });
  return csvResponse(batchCsv(r), `aimers-batch-report-${todayInIndia()}.csv`);
}

/** GET …/tests/<id>/results/export: every attempt at one test. */
export async function testResultsExportResponse(req: Request, role: Role, testId: string): Promise<Response> {
  const s = await staffUser(req, role, `/${role}/tests/${testId}/results`);
  if (s.error) return s.error;
  const r = await testResultsForStaff(s.actor, testId);
  if (!r) return new Response("Not found", { status: 404 });
  const STATUS: Record<string, string> = { in_progress: "In progress", submitted: "Submitted", auto_submitted: "Time ran out" };
  const body = toCsv([
    ["Student", "Email", "Batch", "Attempt", "Status", "Score", `Out of`, "Percent", "Time taken (s)", "Submitted at"],
    ...r.rows.map((a) => [a.student, a.email, a.batch, a.attemptNo, STATUS[a.status] ?? a.status, a.score ?? "", r.test.maxScore, a.percent ?? "", a.timeTakenSec ?? "", a.submittedAt ?? ""]),
  ]);
  return csvResponse(body, `aimers-test-results-${todayInIndia()}.csv`);
}
