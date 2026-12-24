import { Calendar } from "@/components/features/calendar/calendar";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function AdminCalendarPage({ searchParams }: PageProps<"/admin/calendar">) {
  const user = await requireRole(["admin"], "/admin/calendar");
  return <Calendar user={user} searchParams={await searchParams} />;
}
