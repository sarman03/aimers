import { AddQuestionsPage } from "@/components/exams/staff-pages";
import { addQuestionsAction } from "../../actions";

export const instant = false;

export default function Page({ params, searchParams }: PageProps<"/admin/tests/[id]/add">) {
  return <AddQuestionsPage role="admin" base="/admin/tests" action={addQuestionsAction} params={params} searchParams={searchParams} />;
}
