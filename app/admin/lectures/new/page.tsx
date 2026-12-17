import { NewLecturePage } from "@/components/lectures/staff-pages";
import { saveLectureAction } from "../actions";

export const instant = false;

export default function Page() {
  return <NewLecturePage role="admin" base="/admin/lectures" action={saveLectureAction} />;
}
