import { notFound } from "next/navigation";
import { removeAnnouncement } from "../actions";
import { AnnouncementForm } from "@/components/admin/content/announcement-form";
import { DeleteButton } from "@/components/admin/delete-button";
import { PageHeader } from "@/components/admin/page-header";
import { batchOptions } from "@/lib/admin/catalog/batches";
import { getAnnouncementAdmin } from "@/lib/admin/content/announcements";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function EditAnnouncementPage({ params }: PageProps<"/admin/announcements/[id]">) {
  const { id } = await params;
  await requireRole(["admin"], `/admin/announcements/${id}`);
  const a = /^[a-f0-9]{24}$/.test(id) ? await getAnnouncementAdmin(id) : null;
  if (!a) notFound();
  return (
    <>
      <PageHeader title={a.title} />
      <AnnouncementForm initial={a} batches={await batchOptions()} defaultPublishAt={a.publishAt} />
      <div className="mt-6">
        <DeleteButton action={removeAnnouncement} id={a.id} label="Delete announcement" confirmText={`Delete "${a.title}"?`} />
      </div>
    </>
  );
}
