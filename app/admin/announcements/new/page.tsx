import { AnnouncementForm } from "@/components/admin/content/announcement-form";
import { PageHeader } from "@/components/admin/page-header";
import { batchOptions } from "@/lib/admin/catalog/batches";
import { toDateTimeInput } from "@/lib/admin/dates";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function NewAnnouncementPage() {
  await requireRole(["admin"], "/admin/announcements/new");
  return (
    <>
      <PageHeader title="New announcement" />
      <AnnouncementForm batches={await batchOptions()} defaultPublishAt={toDateTimeInput(new Date())} />
    </>
  );
}
