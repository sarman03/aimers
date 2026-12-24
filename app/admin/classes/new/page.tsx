import { ClassForm } from "@/components/admin/classes/class-form";
import { PageHeader } from "@/components/admin/page-header";
import { classFormOptions } from "@/lib/admin/classes/classes";
import { defaultClassStart, startFromAddress } from "@/lib/admin/dates";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

export default async function NewClassPage({ searchParams }: PageProps<"/admin/classes/new">) {
  await requireRole(["admin"], "/admin/classes/new");
  const sp = await searchParams;
  const start = startFromAddress(sp.start) ?? defaultClassStart();
  const teacher = typeof sp.teacher === "string" ? sp.teacher : "";
  const options = await classFormOptions();
  return (
    <>
      <PageHeader title="Schedule class" description="Create the meeting in the Aimers Google account first (Calendar → New event → Add Google Meet), then paste its link here." />
      <ClassForm key={`${start}${teacher}`} options={options} defaultStart={start} defaultTeacher={options.faculty.some((f) => f.value === teacher) ? teacher : ""} />
    </>
  );
}
