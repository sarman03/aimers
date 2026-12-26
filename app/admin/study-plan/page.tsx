import { StudyPlanPage } from "@/components/plan/plan-pages";

export const instant = false;

export default function Page({ searchParams }: PageProps<"/admin/study-plan">) {
  return <StudyPlanPage role="admin" searchParams={searchParams} />;
}
