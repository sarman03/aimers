import { StudyPlanPage } from "@/components/plan/plan-pages";

export const instant = false;

export default function Page({ searchParams }: PageProps<"/teacher/study-plan">) {
  return <StudyPlanPage role="teacher" searchParams={searchParams} />;
}
