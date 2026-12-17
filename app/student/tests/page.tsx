import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { TestCard } from "@/components/exams/student-tests";
import { requireRole } from "@/lib/auth/session";
import { requestNow } from "@/lib/classes/status";
import { listStudentTests } from "@/lib/exams/views";

export const instant = false;

export default async function StudentTestsPage() {
  const user = await requireRole(["student"], "/student/tests");
  const rows = await listStudentTests(user.id, new Date(requestNow()));
  const groups = [
    { id: "now", title: "Available now", rows: rows.filter((r) => r.state === "open" || r.state === "in_progress") },
    { id: "upcoming", title: "Upcoming", rows: rows.filter((r) => r.state === "upcoming") },
    { id: "past", title: "Completed and past", rows: rows.filter((r) => r.state === "done" || r.state === "ended" || r.state === "closed") },
  ].filter((g) => g.rows.length > 0);
  return (
    <>
      <h1 className="text-3xl font-extrabold">Tests</h1>
      <p className="mt-2 text-slate-600">Tests for your batches, and free tests. Your answers save as you go, so a dropped connection or a reload won&rsquo;t lose them.</p>
      {groups.length === 0 ? (
        <div className="mt-6">
          <EmptyState title="No tests yet" description="Tests from your teachers appear here." action={<ButtonLink href="/student/courses" variant="outline">My courses</ButtonLink>} />
        </div>
      ) : (
        groups.map((g) => (
          <section key={g.id} aria-labelledby={`tests-${g.id}`} className="mt-8">
            <h2 id={`tests-${g.id}`} className="text-lg font-bold">{g.title}</h2>
            <ul className="mt-3 grid gap-4 md:grid-cols-2 xl:grid-cols-3">{g.rows.map((t) => <TestCard key={t.id} t={t} />)}</ul>
          </section>
        ))
      )}
    </>
  );
}
