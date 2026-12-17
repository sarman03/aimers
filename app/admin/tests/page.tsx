import { TestsListPage } from "@/components/exams/staff-pages";

export const instant = false;

export default function TestsPage({ searchParams }: PageProps<"/admin/tests">) {
  return <TestsListPage role="admin" base="/admin/tests" searchParams={searchParams} />;
}
