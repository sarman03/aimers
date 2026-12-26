import { StaffTestsPage } from "@/components/exams/staff-pages";

export const instant = false;

export default function TestsPage({ searchParams }: PageProps<"/admin/tests">) {
  return <StaffTestsPage role="admin" searchParams={searchParams} />;
}
