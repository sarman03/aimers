import { TestsListPage } from "@/components/exams/staff-pages";

export const instant = false;

export default function TestsPage({ searchParams }: PageProps<"/teacher/tests">) {
  return <TestsListPage role="teacher" base="/teacher/tests" searchParams={searchParams} />;
}
