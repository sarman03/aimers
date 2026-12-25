import { TestCard } from "@/components/exams/student-tests";
import type { StudentTestRow } from "@/lib/exams/views";

/** Tests as Available now, Upcoming, and Completed and past. `level` is the level of these headings. */
export function StudentTestGroups({ rows, id, level }: { rows: StudentTestRow[]; id: string; level: 2 | 3 }) {
  const Heading = `h${level}` as "h2" | "h3";
  const groups = [
    { key: "now", title: "Available now", rows: rows.filter((r) => r.state === "open" || r.state === "in_progress") },
    { key: "upcoming", title: "Upcoming", rows: rows.filter((r) => r.state === "upcoming") },
    { key: "past", title: "Completed and past", rows: rows.filter((r) => r.state === "done" || r.state === "ended" || r.state === "closed") },
  ].filter((g) => g.rows.length > 0);
  return groups.map((g) => (
    <section key={g.key} aria-labelledby={`${id}-${g.key}`} className="mt-6">
      <Heading id={`${id}-${g.key}`} className="text-lg font-bold">{g.title}</Heading>
      <ul className="mt-3 grid gap-4 md:grid-cols-2 xl:grid-cols-3">{g.rows.map((t) => <TestCard key={t.id} t={t} headingLevel={level === 2 ? 3 : 4} />)}</ul>
    </section>
  ));
}
