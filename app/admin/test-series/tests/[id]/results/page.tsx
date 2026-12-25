import { TestResultsPage } from "@/components/exams/staff-pages";

export const instant = false;

export default function Page({ params }: PageProps<"/admin/test-series/tests/[id]/results">) {
  return <TestResultsPage role="admin" area="series" params={params} />;
}
