import { ChapterTestsPage } from "@/components/exams/staff-pages";

export const instant = false;

export default function TestsPage({ searchParams }: PageProps<"/teacher/tests">) {
  return <ChapterTestsPage role="teacher" searchParams={searchParams} />;
}
