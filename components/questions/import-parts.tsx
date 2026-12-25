import { AlertTriangle } from "lucide-react";
import { Table, Td, Th } from "@/components/admin/table";
import type { PreviewRow } from "@/lib/questions/import";

/* Shared by the question import and the test upload. */

export function FileField({ label, hint }: { label: string; hint: string }) {
  return (
    <div>
      <label htmlFor="import-file" className="text-sm font-semibold text-navy-900">{label}</label>
      <input id="import-file" name="file" type="file" required accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" aria-describedby="import-hint" className="mt-1.5 block w-full rounded-lg border border-navy-200 bg-white text-sm text-navy-900 file:mr-3 file:min-h-11 file:cursor-pointer file:border-0 file:bg-navy-900 file:px-4 file:font-semibold file:text-white" />
      <p id="import-hint" className="mt-1 text-xs text-slate-600">{hint}</p>
    </div>
  );
}

export function ProblemRows({ rows }: { rows: PreviewRow[] }) {
  const problems = rows.filter((r) => !r.ok);
  if (problems.length === 0) return null;
  return (
    <div>
      <h3 className="mb-2 flex items-center gap-2 font-bold text-red-800"><AlertTriangle className="h-4 w-4" aria-hidden /> Rows with problems</h3>
      <Table caption="Rows with problems" head={<><Th>Row</Th><Th>Question</Th><Th>Problems</Th></>}>
        {problems.map((r) => (
          <tr key={r.line}>
            <Td className="tabular-nums">{r.line}</Td>
            <Td className="max-w-xs [overflow-wrap:anywhere]">{r.question || <span className="text-slate-500">(empty)</span>}</Td>
            <Td><ul className="list-disc pl-4 text-red-800">{r.errors.map((e) => <li key={e}>{e}</li>)}</ul></Td>
          </tr>
        ))}
      </Table>
    </div>
  );
}

const SHOWN = 200;

export function ReadyRows({ rows, title }: { rows: PreviewRow[]; title: string }) {
  const ready = rows.filter((r) => r.ok);
  if (ready.length === 0) return null;
  return (
    <div>
      <h3 className="mb-2 font-bold">{title}</h3>
      <Table caption={title} head={<><Th>Row</Th><Th>Question</Th><Th>Subject › chapter › topic</Th><Th>Options</Th><Th>Answer</Th></>}>
        {ready.slice(0, SHOWN).map((r) => (
          <tr key={r.line}>
            <Td className="tabular-nums">{r.line}</Td>
            <Td className="max-w-xs [overflow-wrap:anywhere]">{r.question}</Td>
            <Td>
              {[r.subject, r.chapter, r.topic].filter(Boolean).join(" › ")}
              {r.creates.length > 0 && <span className="block text-xs font-semibold text-gold-700">Creates {r.creates.join(" and ")}</span>}
            </Td>
            <Td className="tabular-nums">{r.options}</Td>
            <Td className="font-semibold">{r.correct}</Td>
          </tr>
        ))}
      </Table>
      {ready.length > SHOWN && <p className="mt-2 text-sm text-slate-600">Showing the first {SHOWN} of {ready.length}.</p>}
    </div>
  );
}
