import Link from "next/link";
import { Table, Td, Th } from "@/components/admin/table";
import { formatDateTime } from "@/lib/format";
import type { StudentResultRow } from "@/lib/reports/student";

/** A student's finished attempts, newest first. `href` decides where each test links (the student's result, or staff results). */
export function ResultsTable({ rows, href, caption }: { rows: StudentResultRow[]; href: (r: StudentResultRow) => string; caption: string }) {
  return (
    <Table caption={caption} head={<><Th>Test</Th><Th>Score</Th><Th>Submitted</Th></>}>
      {rows.map((r) => (
        <tr key={r.attemptId}>
          <Td className="max-w-sm">
            <Link href={href(r)} className="font-semibold text-navy-800 underline-offset-4 hover:underline [overflow-wrap:anywhere]">{r.title}</Link>
            {r.attemptNo > 1 && <span className="ml-2 text-xs text-slate-600">attempt {r.attemptNo}</span>}
          </Td>
          <Td className="whitespace-nowrap tabular-nums">{r.score}/{r.maxScore} <span className="text-slate-600">({r.percent}%)</span></Td>
          <Td className="whitespace-nowrap text-sm">{formatDateTime(r.at)}{r.auto && <span className="block text-xs text-slate-600">Time ran out</span>}</Td>
        </tr>
      ))}
    </Table>
  );
}
