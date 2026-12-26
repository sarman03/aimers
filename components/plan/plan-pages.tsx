import Link from "next/link";
import { notFound } from "next/navigation";
import { DeleteButton } from "@/components/admin/delete-button";
import { PageHeader } from "@/components/admin/page-header";
import { STATUS_LABELS } from "@/components/exams/staff-tests";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import type { Actor } from "@/lib/admin/actor";
import { toDateInput } from "@/lib/admin/dates";
import type { AdminFormState } from "@/lib/admin/form-data";
import { requireRole } from "@/lib/auth/session";
import { longDay, rangeLabel } from "@/lib/calendar/range";
import { requestNow } from "@/lib/classes/status";
import { testPaths } from "@/lib/exams/area";
import type { PlanUploadState } from "@/lib/plan/form-action";
import { planDays } from "@/lib/plan/labels";
import { getPlanItem, listPlan, planBatchOptions, planMonths, planSubjects, type PlanRow } from "@/lib/plan/plan";
import { cn } from "@/lib/utils";
import { PlanChip } from "./plan-chip";
import { PlanForm } from "./plan-form";
import { PlanUpload } from "./plan-upload";

type Role = "admin" | "teacher";
type SP = Promise<Record<string, string | string[] | undefined>>;
type Action = (prev: AdminFormState, fd: FormData) => Promise<AdminFormState>;
type UploadAction = (prev: PlanUploadState, fd: FormData) => Promise<PlanUploadState>;

const base = (role: Role) => `/${role}/study-plan`;
const ID = /^[a-f0-9]{24}$/;

async function staff(role: Role, path: string): Promise<Actor> {
  const user = await requireRole([role], path);
  return { id: user.id, role: user.role };
}

function Crumb({ role, current }: { role: Role; current: string }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-3 text-sm text-slate-600">
      <Link href={base(role)} className="font-semibold text-navy-800 underline-offset-4 hover:underline">Study plan</Link> / {current}
    </nav>
  );
}

/** Make the real test from a planned one, or open the one already made. */
function TestLinks({ p, role }: { p: PlanRow; role: Role }) {
  const link = "inline-flex min-h-11 items-center text-sm font-semibold text-navy-800 underline-offset-4 hover:underline";
  if (p.test) return <Link href={`${testPaths(role, p.test.area).tests}/${p.test.id}`} className={link}>Open test ({STATUS_LABELS[p.test.status].toLowerCase()})</Link>;
  if (!p.canEdit) return null;
  const { tests } = testPaths(role, p.area);
  return (
    <>
      <Link href={`${tests}/new?plan=${p.id}`} className={link}>Make test<span className="sr-only">: {p.title}</span></Link>
      {p.area === "series" && <Link href={`${tests}/upload?plan=${p.id}`} className={link}>Upload from Excel<span className="sr-only">: {p.title}</span></Link>}
    </>
  );
}

function Entry({ p, role }: { p: PlanRow; role: Role }) {
  return (
    <li className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 px-4 py-3.5 sm:px-5">
      <div className="min-w-0 flex-1 basis-72 [overflow-wrap:anywhere]">
        <p className="flex flex-wrap items-center gap-2"><PlanChip kind={p.kind} /><span className="font-semibold text-navy-900">{p.title}</span></p>
        <p className="mt-1 text-sm text-slate-600">{[p.subject, p.toDay !== p.fromDay && planDays(p), p.unit !== p.title && p.unit].filter(Boolean).join(" · ")}</p>
        {p.syllabus && <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{p.syllabus}</p>}
        <p className="mt-1 text-xs text-slate-600">For {p.batches.map((b) => b.label).join(", ")}</p>
      </div>
      <div className="flex flex-wrap items-center gap-x-4">
        {p.kind === "test" && <TestLinks p={p} role={role} />}
        {p.canEdit && <Link href={`${base(role)}/${p.id}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-gold-700 underline-offset-4 hover:underline">Edit<span className="sr-only"> {p.title}</span></Link>}
      </div>
    </li>
  );
}

const fieldClass = "mt-1 h-11 w-full rounded-lg border border-navy-200 bg-white px-3 text-sm text-navy-900";

export async function StudyPlanPage({ role, searchParams }: { role: Role; searchParams: SP }) {
  const actor = await staff(role, base(role));
  const sp = await searchParams;
  const id = (k: string) => (typeof sp[k] === "string" && ID.test(sp[k]) ? sp[k] : "");
  const [subject, batch] = [id("subject"), id("batch")];
  const [months, { courses, series }, subjects] = await Promise.all([planMonths(actor), planBatchOptions(actor), planSubjects(actor)]);
  const now = toDateInput(new Date(requestNow())).slice(0, 7);
  const asked = typeof sp.month === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.month) ? sp.month : "";
  const month = asked || months.find((m) => m >= now) || months.at(-1) || now;
  const rows = await listPlan(actor, { subject, batch, month });
  const shown = [...new Set([...months, month])].sort();
  const href = (m: string) => `${base(role)}?${new URLSearchParams({ month: m, ...(subject && { subject }), ...(batch && { batch }) })}`;
  const days = [...new Set(rows.map((r) => r.fromDay))].map((day) => ({ day, list: rows.filter((r) => r.fromDay === day) }));
  const select = (name: string, label: string, any: string, value: string, options: { value: string; label: string }[]) => (
    <label className="min-w-0 flex-1 basis-52 text-[13px] font-semibold text-slate-600">
      {label}
      <select name={name} defaultValue={value} className={fieldClass}><option value="">{any}</option>{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
    </label>
  );
  return (
    <>
      <PageHeader
        title="Study plan"
        description="Which chapter is taught when, with its PYQ day and test. Students see it on their course page and calendar. Times are set later, when you make each test or schedule each class."
        action={courses.length + series.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <Link href={`${base(role)}/upload`} className={buttonClasses({ variant: "outline" })}>Upload from Excel</Link>
            <Link href={`${base(role)}/new`} className={buttonClasses()}>Add entry</Link>
          </div>
        )}
      />
      {courses.length + series.length === 0 ? (
        <EmptyState title="No batches yet" description={role === "admin" ? "Add a course batch or a test series first." : "Ask the admin to assign you a batch or a test series."} />
      ) : (
        <>
          <nav aria-label="Month" className="mb-4 flex flex-wrap gap-2">
            {shown.map((m) => (
              <Link key={m} href={href(m)} aria-current={m === month ? "page" : undefined} className={cn("inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold", m === month ? "border-navy-900 bg-navy-900 text-white" : "border-navy-200 bg-white text-navy-900 hover:bg-navy-50")}>
                {rangeLabel("month", `${m}-01`)}
              </Link>
            ))}
          </nav>
          <form key={`${subject}${batch}`} method="get" action={base(role)} role="search" aria-label="Filter the study plan" className="mb-6 flex flex-wrap items-end gap-3 rounded-2xl border border-navy-100 bg-white p-4">
            <input type="hidden" name="month" value={month} />
            {select("subject", "Subject", "All subjects", subject, subjects)}
            {select("batch", "For", "Everyone", batch, [...courses, ...series])}
            <button type="submit" className={buttonClasses({ variant: "secondary" })}>Show</button>
          </form>
          {rows.length === 0 ? (
            <EmptyState title={subject || batch ? "Nothing matches" : "Nothing planned this month"} description={subject || batch ? "Try another month, or fewer filters." : "Add entries one by one, or upload a whole schedule from Excel."} />
          ) : (
            <ol className="grid gap-6">
              {days.map(({ day, list }) => {
                const tests = list.filter((p) => p.kind === "test").length;
                return (
                  <li key={day}>
                    <h2 className="flex flex-wrap items-center gap-x-3 gap-y-1 text-base font-bold">{longDay(day)}{tests > 1 && <span className="rounded-full bg-gold-50 px-2.5 py-0.5 text-xs font-bold text-gold-700 ring-1 ring-inset ring-gold-300">{tests} tests this day</span>}</h2>
                    <ul className="mt-2 divide-y divide-navy-100 rounded-2xl border border-navy-100 bg-white">{list.map((p) => <Entry key={p.id} p={p} role={role} />)}</ul>
                  </li>
                );
              })}
            </ol>
          )}
        </>
      )}
    </>
  );
}

export async function NewPlanPage({ role, action }: { role: Role; action: Action }) {
  const actor = await staff(role, `${base(role)}/new`);
  const [{ courses, series }, subjects] = await Promise.all([planBatchOptions(actor), planSubjects(actor)]);
  return (
    <>
      <Crumb role={role} current="New" />
      <PageHeader title="Add to the study plan" description="Choose the days. Any day of the week is fine, Sundays too." />
      <PlanForm action={action} subjects={subjects} courses={courses} series={series} allSubjects={role === "admin"} />
    </>
  );
}

export async function EditPlanPage({ role, params, action, deleteAction }: { role: Role; params: Promise<{ id: string }>; action: Action; deleteAction: Action }) {
  const { id } = await params;
  const actor = await staff(role, `${base(role)}/${id}`);
  const p = await getPlanItem(actor, id);
  if (!p) notFound();
  const [{ courses, series }, subjects] = await Promise.all([planBatchOptions(actor), planSubjects(actor)]);
  return (
    <>
      <Crumb role={role} current="Edit" />
      <PageHeader title={p.title} description={`${p.subject}, ${planDays(p)} ${p.toDay.slice(0, 4)}`} action={p.kind === "test" && <div className="flex flex-wrap gap-x-4"><TestLinks p={p} role={role} /></div>} />
      {p.canEdit ? (
        <>
          <PlanForm action={action} initial={p} subjects={subjects} courses={courses} series={series} allSubjects={role === "admin"} />
          <div className="mt-6"><DeleteButton action={deleteAction} id={p.id} label="Delete entry" confirmText={`Delete "${p.title}" from the study plan? ${p.test ? "The test made from it stays." : "Students stop seeing it."}`} /></div>
        </>
      ) : (
        <EmptyState title="You can't change this entry" description="It is for another subject, or for batches you don't teach. Ask the admin." />
      )}
    </>
  );
}

export async function UploadPlanPage({ role, previewAction, commitAction }: { role: Role; previewAction: UploadAction; commitAction: UploadAction }) {
  await staff(role, `${base(role)}/upload`);
  return (
    <>
      <Crumb role={role} current="Upload from Excel" />
      <PageHeader title="Upload a study plan" description="Add a whole schedule from one file. You see every entry before anything is saved." />
      <PlanUpload template={`${base(role)}/upload/template`} previewAction={previewAction} commitAction={commitAction} />
    </>
  );
}
