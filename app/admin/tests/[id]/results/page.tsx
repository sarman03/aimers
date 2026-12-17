import { TestResultsPage } from "@/components/exams/staff-pages";

export const instant = false;

export default function Page({ params }: PageProps<"/admin/tests/[id]/results">) {
  return <TestResultsPage role="admin" base="/admin/tests" params={params} />;
}
