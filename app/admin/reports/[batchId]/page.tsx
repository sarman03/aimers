import { BatchReportPage } from "@/components/reports/staff-reports";

export const instant = false;

export default function Page({ params, searchParams }: PageProps<"/admin/reports/[batchId]">) {
  return <BatchReportPage role="admin" base="/admin/reports" testsBase="/admin/tests" params={params} searchParams={searchParams} />;
}
