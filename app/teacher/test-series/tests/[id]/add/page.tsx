import { AddQuestionsPage } from "@/components/exams/staff-pages";
import { addQuestionsAction } from "@/app/teacher/tests/actions";

export const instant = false;

export default function Page({ params, searchParams }: PageProps<"/teacher/test-series/tests/[id]/add">) {
  return <AddQuestionsPage role="teacher" area="series" action={addQuestionsAction} params={params} searchParams={searchParams} />;
}
