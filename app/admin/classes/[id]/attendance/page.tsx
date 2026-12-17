import { AttendancePage } from "@/components/features/classes/attendance-page";
import { saveAttendanceAction } from "../../actions";

export const instant = false;

export default async function Page({ params }: PageProps<"/admin/classes/[id]/attendance">) {
  const { id } = await params;
  return <AttendancePage role="admin" back="/admin/classes" backLabel="Live classes" classHref={`/admin/classes/${id}`} classId={id} action={saveAttendanceAction} />;
}
