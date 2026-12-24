import Link from "next/link";
import { ClassRequestForm } from "@/components/teacher/class-request-form";
import { EmptyState } from "@/components/ui/empty-state";
import { defaultClassStart, startFromAddress } from "@/lib/admin/dates";
import { requireRole } from "@/lib/auth/session";
import { teacherClassOptions } from "@/lib/classes/requests";

export const instant = false;

export default async function NewTeacherClassPage({ searchParams }: PageProps<"/teacher/classes/new">) {
  const user = await requireRole(["teacher"], "/teacher/classes/new");
  const options = await teacherClassOptions(user.id);
  const start = startFromAddress((await searchParams).start) ?? defaultClassStart();
  return (
    <>
      <nav aria-label="Breadcrumb" className="text-sm text-slate-600">
        <Link href="/teacher/classes" className="font-semibold text-navy-800 underline-offset-4 hover:underline">Class schedule</Link> / Schedule class
      </nav>
      <h1 className="mt-3 text-3xl font-extrabold">Schedule a class</h1>
      <p className="mt-2 max-w-3xl text-slate-600">
        Create the meeting first (for example in Google Calendar, with Google Meet), then paste its link here. The admin approves the class before students see it.
        It can&rsquo;t overlap another class of the same batch, or another of your classes.
      </p>
      <div className="mt-6">
        {options.batches.length === 0
          ? <EmptyState title="No batches yet" description="The admin assigns your batches and subjects. Once they have, you can schedule classes for them." />
          : <ClassRequestForm key={start} options={options} defaultStart={start} />}
      </div>
    </>
  );
}
