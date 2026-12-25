import { ChapterTestsPage } from "@/components/exams/staff-pages";

export const instant = false;

export default function TestsPage({ searchParams }: PageProps<"/admin/tests">) {
  return <ChapterTestsPage role="admin" searchParams={searchParams} />;
}
