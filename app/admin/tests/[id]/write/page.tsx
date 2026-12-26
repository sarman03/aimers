import { WriteQuestionsPage } from "@/components/exams/staff-pages";
import { writeQuestionsAction } from "../../actions";

export const instant = false;

export default function Page({ params, searchParams }: PageProps<"/admin/tests/[id]/write">) {
  return <WriteQuestionsPage role="admin" action={writeQuestionsAction} params={params} searchParams={searchParams} />;
}
