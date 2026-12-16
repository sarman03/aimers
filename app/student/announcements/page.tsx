import { AnnouncementList } from "@/components/features/announcements/announcement-list";
import { EmptyState } from "@/components/ui/empty-state";
import { requireRole } from "@/lib/auth/session";
import { listStudentAnnouncements } from "@/lib/dashboard/announcements";

export const instant = false;

export default async function StudentAnnouncementsPage() {
  const user = await requireRole(["student"], "/student/announcements");
  const items = await listStudentAnnouncements(user.id);
  return (
    <>
      <h1 className="text-3xl font-extrabold">Announcements</h1>
      <p className="mt-2 text-slate-600">News from Aimers and notices for your batches.</p>
      <div className="mt-8">
        {items.length === 0 ? <EmptyState title="No announcements right now" /> : <AnnouncementList items={items} />}
      </div>
    </>
  );
}
