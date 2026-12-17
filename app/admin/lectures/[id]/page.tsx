import { EditLecturePage } from "@/components/lectures/staff-pages";
import { deleteLectureAction, saveLectureAction } from "../actions";

export const instant = false;

export default async function Page({ params }: PageProps<"/admin/lectures/[id]">) {
  const { id } = await params;
  return <EditLecturePage role="admin" base="/admin/lectures" id={id} save={saveLectureAction} remove={deleteLectureAction} />;
}
