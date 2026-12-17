import { AddQuestionsPage } from "@/components/exams/staff-pages";
import { addQuestionsAction } from "../../actions";

export const instant = false;

export default function Page({ params, searchParams }: PageProps<"/teacher/tests/[id]/add">) {
  return <AddQuestionsPage role="teacher" base="/teacher/tests" action={addQuestionsAction} params={params} searchParams={searchParams} />;
}
