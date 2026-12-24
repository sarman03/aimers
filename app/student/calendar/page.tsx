import { Calendar } from "@/components/features/calendar/calendar";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function StudentCalendarPage({ searchParams }: PageProps<"/student/calendar">) {
  const user = await requireRole(["student"], "/student/calendar");
  return <Calendar user={user} searchParams={await searchParams} />;
}
