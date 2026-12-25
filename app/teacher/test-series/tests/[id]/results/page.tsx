import { TestResultsPage } from "@/components/exams/staff-pages";

export const instant = false;

export default function Page({ params }: PageProps<"/teacher/test-series/tests/[id]/results">) {
  return <TestResultsPage role="teacher" area="series" params={params} />;
}
