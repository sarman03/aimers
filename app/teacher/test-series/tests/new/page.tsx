import { NewTestPage } from "@/components/exams/staff-pages";
import { saveTestAction } from "@/app/teacher/tests/actions";

export const instant = false;

export default function Page() {
  return <NewTestPage role="teacher" area="series" action={saveTestAction} />;
}
