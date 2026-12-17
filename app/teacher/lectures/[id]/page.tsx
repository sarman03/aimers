import { EditLecturePage } from "@/components/lectures/staff-pages";
import { deleteTeacherLectureAction, saveTeacherLectureAction } from "../actions";

export const instant = false;

export default async function Page({ params }: PageProps<"/teacher/lectures/[id]">) {
  const { id } = await params;
  return <EditLecturePage role="teacher" base="/teacher/lectures" id={id} save={saveTeacherLectureAction} remove={deleteTeacherLectureAction} />;
}
