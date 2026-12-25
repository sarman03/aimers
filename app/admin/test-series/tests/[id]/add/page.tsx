import { AddQuestionsPage } from "@/components/exams/staff-pages";
import { addQuestionsAction } from "@/app/admin/tests/actions";

export const instant = false;

export default function Page({ params, searchParams }: PageProps<"/admin/test-series/tests/[id]/add">) {
  return <AddQuestionsPage role="admin" area="series" action={addQuestionsAction} params={params} searchParams={searchParams} />;
}
