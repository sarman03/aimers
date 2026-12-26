import { NewTestPage } from "@/components/exams/staff-pages";
import { saveTestAction } from "@/app/teacher/tests/actions";

export const instant = false;

export default function Page({ searchParams }: PageProps<"/teacher/test-series/tests/new">) {
  return <NewTestPage role="teacher" area="series" action={saveTestAction} searchParams={searchParams} />;
}
