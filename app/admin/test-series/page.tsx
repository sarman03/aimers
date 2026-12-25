import { TestSeriesPage } from "@/components/exams/staff-pages";

export const instant = false;

export default function Page({ searchParams }: PageProps<"/admin/test-series">) {
  return <TestSeriesPage role="admin" searchParams={searchParams} />;
}
