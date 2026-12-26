import { WriteQuestionsPage } from "@/components/exams/staff-pages";
import { writeQuestionsAction } from "../../actions";

export const instant = false;

export default function Page({ params, searchParams }: PageProps<"/teacher/tests/[id]/write">) {
  return <WriteQuestionsPage role="teacher" action={writeQuestionsAction} params={params} searchParams={searchParams} />;
}
