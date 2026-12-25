import { TestSeriesPage } from "@/components/exams/staff-pages";

export const instant = false;

export default function Page({ searchParams }: PageProps<"/teacher/test-series">) {
  return <TestSeriesPage role="teacher" searchParams={searchParams} />;
}
