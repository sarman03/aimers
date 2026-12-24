import { Calendar } from "@/components/features/calendar/calendar";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function TeacherCalendarPage({ searchParams }: PageProps<"/teacher/calendar">) {
  const user = await requireRole(["teacher"], "/teacher/calendar");
  return <Calendar user={user} searchParams={await searchParams} />;
}
