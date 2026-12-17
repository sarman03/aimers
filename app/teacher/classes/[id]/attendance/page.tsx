import { AttendancePage } from "@/components/features/classes/attendance-page";
import { saveAttendanceAction } from "../../actions";

export const instant = false;

export default async function Page({ params }: PageProps<"/teacher/classes/[id]/attendance">) {
  const { id } = await params;
  return <AttendancePage role="teacher" back="/teacher/classes" backLabel="Class schedule" classId={id} action={saveAttendanceAction} />;
}
