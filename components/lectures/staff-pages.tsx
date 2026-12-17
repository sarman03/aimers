import Link from "next/link";
import { notFound } from "next/navigation";
import { DeleteButton } from "@/components/admin/delete-button";
import { Flash } from "@/components/admin/flash";
import { PageHeader } from "@/components/admin/page-header";
import { Pager } from "@/components/materials/staff-materials";
import { ButtonLink } from "@/components/ui/button";
import type { AdminFormState } from "@/lib/admin/form-data";
import { requireRole } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import { getLectureForStaff, lectureFormOptions, listLecturesForStaff } from "@/lib/lectures/lectures";
import { LectureForm } from "./lecture-form";
import { LectureFiltersForm, StaffLecturesTable, lectureFiltersHref, readLectureFilters } from "./staff-lectures";
import { VideoPlayer } from "./video-player";

type Role = "admin" | "teacher";
type Action = (prev: AdminFormState, fd: FormData) => Promise<AdminFormState>;
type SP = Promise<Record<string, string | string[] | undefined>>;
const crumb = "font-semibold text-navy-800 underline-offset-4 hover:underline";

const COPY: Record<Role, { title: string; description: string; empty: string }> = {
  admin: {
    title: "Recorded lectures",
    description: "Lecture videos for your batches. Students with active access to a lecture's batches can watch it; free lectures are open to every signed-in student.",
    empty: "Upload a recording to share it with a batch.",
  },
  teacher: {
    title: "Recorded lectures",
    description: "Upload recordings of your lectures for your batches. You can edit what you uploaded; lectures the admin added for your batches are listed too.",
    empty: "Upload a recording for one of your batches.",
  },
};

async function actorFor(role: Role, path: string) {
  const user = await requireRole([role], path);
  return { id: user.id, role: user.role };
}

export async function LecturesListPage({ role, base, searchParams }: { role: Role; base: string; searchParams: SP }) {
  const actor = await actorFor(role, base);
  const filters = readLectureFilters(await searchParams);
  const [{ rows, total, pageSize }, options] = await Promise.all([listLecturesForStaff(actor, filters), lectureFormOptions(actor)]);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const copy = COPY[role];
  return (
    <>
      <Flash searchParams={searchParams} />
      <PageHeader title={copy.title} description={copy.description} action={<ButtonLink href={`${base}/new`}>Upload lecture</ButtonLink>} />
      <LectureFiltersForm base={base} filters={filters} subjects={options.subjects} batches={options.batches} />
      <StaffLecturesTable rows={rows} base={base} emptyText={copy.empty} />
      <Pager page={filters.page ?? 1} pages={pages} href={(p) => lectureFiltersHref(base, filters, p)} />
    </>
  );
}

export async function NewLecturePage({ role, base, action }: { role: Role; base: string; action: Action }) {
  const actor = await actorFor(role, `${base}/new`);
  const options = await lectureFormOptions(actor);
  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-3 text-sm text-slate-600">
        <Link href={base} className={crumb}>Recorded lectures</Link> / Upload
      </nav>
      <PageHeader
        title="Upload lecture"
        description="Choose the video first; it uploads while you fill in the details. Recording on Google Meet needs a paid plan, so record the screen with a free recorder such as OBS and save it as MP4."
      />
      <LectureForm action={action} options={options} />
    </>
  );
}

export async function EditLecturePage({ role, base, id, save, remove }: { role: Role; base: string; id: string; save: Action; remove: Action }) {
  const actor = await actorFor(role, `${base}/${id}`);
  const l = await getLectureForStaff(actor, id);
  if (!l) notFound();
  const options = await lectureFormOptions(actor);
  return (
    <>
      <nav aria-label="Breadcrumb" className="text-sm text-slate-600">
        <Link href={base} className={crumb}>Recorded lectures</Link> / {l.title}
      </nav>
      <h1 className="mt-3 text-3xl font-extrabold">{l.title}</h1>
      <p className="mt-2 text-sm text-slate-600">
        Added {formatDate(l.createdAt)}. Watched by {l.viewers === 1 ? "1 student" : `${l.viewers} students`}.
      </p>
      <section aria-labelledby="preview" className="mt-6 max-w-3xl">
        <h2 id="preview" className="mb-3 text-xl font-bold">Preview</h2>
        <VideoPlayer lectureId={l.id} title={l.title} track={false} />
      </section>
      <section aria-labelledby="details" className="mt-10">
        <h2 id="details" className="mb-3 text-xl font-bold">Details</h2>
        <LectureForm action={save} initial={l} options={options} />
      </section>
      <section aria-labelledby="remove" className="mt-10 max-w-3xl">
        <h2 id="remove" className="text-xl font-bold">Delete</h2>
        <p className="mt-1 text-sm text-slate-600">Removes the lecture, its video and students&rsquo; watch progress. Students lose access straight away.</p>
        <div className="mt-2"><DeleteButton action={remove} id={l.id} confirmText={`Delete "${l.title}" and its video?`} /></div>
      </section>
    </>
  );
}
