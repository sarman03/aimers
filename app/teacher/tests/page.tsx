import { StaffTestsPage } from "@/components/exams/staff-pages";

export const instant = false;

export default function TestsPage({ searchParams }: PageProps<"/teacher/tests">) {
  return <StaffTestsPage role="teacher" searchParams={searchParams} />;
}
