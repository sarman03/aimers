import { ReportsListPage } from "@/components/reports/staff-reports";

export const instant = false;

export default function Page() {
  return <ReportsListPage role="teacher" base="/teacher/reports" />;
}
