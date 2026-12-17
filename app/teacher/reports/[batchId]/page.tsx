import { BatchReportPage } from "@/components/reports/staff-reports";

export const instant = false;

export default function Page({ params, searchParams }: PageProps<"/teacher/reports/[batchId]">) {
  return <BatchReportPage role="teacher" base="/teacher/reports" testsBase="/teacher/tests" params={params} searchParams={searchParams} />;
}
