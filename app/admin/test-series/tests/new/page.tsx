import { NewTestPage } from "@/components/exams/staff-pages";
import { saveTestAction } from "@/app/admin/tests/actions";

export const instant = false;

export default function Page({ searchParams }: PageProps<"/admin/test-series/tests/new">) {
  return <NewTestPage role="admin" area="series" action={saveTestAction} searchParams={searchParams} />;
}
