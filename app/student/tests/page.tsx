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
      {rows.length === 0 ? (
        <div className="mt-6">
          <EmptyState title="No tests yet" description="Tests from your teachers and your test series appear here." action={<ButtonLink href="/student/courses" variant="outline">My courses</ButtonLink>} />
        </div>
      ) : (
        <StudentTestGroups rows={rows} id="tests" level={2} />
      )}
    </>
  );
}
