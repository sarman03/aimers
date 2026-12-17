import { TestResultsPage } from "@/components/exams/staff-pages";

export const instant = false;

export default function Page({ params }: PageProps<"/teacher/tests/[id]/results">) {
  return <TestResultsPage role="teacher" base="/teacher/tests" params={params} />;
}
