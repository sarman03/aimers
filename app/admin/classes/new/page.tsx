import { ClassForm } from "@/components/admin/classes/class-form";
import { PageHeader } from "@/components/admin/page-header";
import { classFormOptions } from "@/lib/admin/classes/classes";
import { defaultClassStart } from "@/lib/admin/dates";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function NewClassPage() {
  await requireRole(["admin"], "/admin/classes/new");
  return (
    <>
      <PageHeader title="Schedule class" description="Create the meeting in the Aimers Google account first (Calendar → New event → Add Google Meet), then paste its link here." />
      <ClassForm options={await classFormOptions()} defaultStart={defaultClassStart()} />
    </>
  );
}
