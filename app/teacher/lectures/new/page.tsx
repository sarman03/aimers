import { NewLecturePage } from "@/components/lectures/staff-pages";
import { saveTeacherLectureAction } from "../actions";

export const instant = false;

export default function Page() {
  return <NewLecturePage role="teacher" base="/teacher/lectures" action={saveTeacherLectureAction} />;
}
