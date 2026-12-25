import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { StudentTestGroups } from "@/components/exams/student-test-groups";
import { requireRole } from "@/lib/auth/session";
import { requestNow } from "@/lib/classes/status";
import { TYPE_GROUPS } from "@/lib/exams/type-groups";
import { listStudentTests } from "@/lib/exams/views";
import { cn } from "@/lib/utils";

export const instant = false;

export default async function StudentTestsPage({ searchParams }: PageProps<"/student/tests">) {
  const user = await requireRole(["student"], "/student/tests");
  const all = await listStudentTests(user.id, new Date(requestNow()));
  const kinds = TYPE_GROUPS.filter((g) => all.some((t) => t.typeGroup === g.key));
  const { type } = await searchParams;
  const chosen = kinds.find((k) => k.key === type)?.key;
  const rows = chosen ? all.filter((t) => t.typeGroup === chosen) : all;
  const areas = [
    { id: "series", title: "Test series", text: "Tests from your test series, and free ones.", rows: rows.filter((t) => t.area === "series") },
    { id: "course", title: "Chapter tests", text: "Tests your teachers set for your batch, and free ones.", rows: rows.filter((t) => t.area === "course") },
  ].filter((a) => a.rows.length > 0);
  return (
    <>
      <h1 className="text-3xl font-extrabold">Tests</h1>
      <p className="mt-2 text-slate-600">Your answers save as you go, so a dropped connection or a reload won&rsquo;t lose them.</p>
      {kinds.length > 1 && (
        <nav aria-label="Type of test" className="mt-5 flex flex-wrap gap-2">
          {[{ key: undefined, label: "All" }, ...kinds].map((k) => {
            const active = k.key === chosen;
            return (
              <Link
                key={k.label}
                href={k.key ? `/student/tests?type=${k.key}` : "/student/tests"}
                aria-current={active ? "page" : undefined}
                className={cn("inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold", active ? "border-navy-900 bg-navy-900 text-white" : "border-navy-200 bg-white text-navy-900 hover:bg-navy-50")}
              >
                {k.label}
              </Link>
            );
          })}
        </nav>
      )}
      {areas.length === 0 ? (
        <div className="mt-6">
          <EmptyState title="No tests yet" description="Tests from your teachers and your test series appear here." action={<ButtonLink href="/student/courses" variant="outline">My courses</ButtonLink>} />
        </div>
      ) : (
        areas.map((a) => (
          <section key={a.id} aria-labelledby={`area-${a.id}`} className="mt-10 border-t border-navy-100 pt-8 first-of-type:border-0 first-of-type:pt-0">
            <h2 id={`area-${a.id}`} className="font-display text-2xl font-bold text-navy-900">{a.title}</h2>
            <p className="mt-1 text-sm text-slate-600">{a.text}</p>
            <StudentTestGroups rows={a.rows} id={a.id} level={3} />
          </section>
        ))
      )}
    </>
  );
}
