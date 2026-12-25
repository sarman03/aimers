import { NewTestPage } from "@/components/exams/staff-pages";
import { saveTestAction } from "../actions";

export const instant = false;

export default function Page() {
  return <NewTestPage role="teacher" area="course" action={saveTestAction} />;
}
