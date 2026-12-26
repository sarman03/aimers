import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/admin/page-header";
import { Pager } from "@/components/materials/staff-materials";
import { TestLinks } from "@/components/plan/plan-pages";
import { NewQuestionsForm } from "@/components/questions/question-form";
import { QuestionFiltersForm } from "@/components/questions/questions-list";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import type { Actor } from "@/lib/admin/actor";
import type { AdminFormState } from "@/lib/admin/form-data";
import { listTestSeriesForStaff } from "@/lib/admin/catalog/test-series";
import { toDateInput } from "@/lib/admin/dates";
import { requireRole } from "@/lib/auth/session";
import { requestNow } from "@/lib/classes/status";
import { testsPath } from "@/lib/exams/area";
import { getTestForStaff, listTestsForStaff, testBatchOptions } from "@/lib/exams/builder";
import { PATTERN_KEYS, PATTERNS, isPattern, patternSummary, type PatternKey } from "@/lib/exams/patterns";
import type { TestUploadState } from "@/lib/exams/upload-form";
import { testResultsForStaff } from "@/lib/exams/views";
import { planDays } from "@/lib/plan/labels";
import { getPlanItem, plannedType, testsToMake, type PlanRow } from "@/lib/plan/plan";
import { questionQuery, readQuestionFilters } from "@/lib/questions/filters";
import { seedOptionIds } from "@/lib/questions/new-ids";
import { listQuestions, questionFormOptions } from "@/lib/questions/questions";
import { cn } from "@/lib/utils";
import { BankPicker } from "./bank-picker";
import { SeriesCard } from "./series-card";
import { TestDetailsForm } from "./test-details-form";
import { TestUploadFlow } from "./test-upload-flow";
import {
  AreaBadge, Breadcrumb, ResultsView, StatusTabs, TestFacts, TestLifecycle, TestSections, TestStatusBadge, TestsTable, WhoFilter, readStatus, readWho, type TestActions,
} from "./staff-tests";

type Role = "admin" | "teacher";
type SP = Promise<Record<string, string | string[] | undefined>>;

async function staff(role: Role, path: string): Promise<Actor> {
  const user = await requireRole([role], path);
  return { id: user.id, role: user.role };
}

const EMPTY = {
  admin: { title: "Nobody to give a test to yet", description: "Add a test series or a course batch first." },
  teacher: { title: "Nobody to give a test to yet", description: "Tests go to your test series and batches. Ask the admin to assign you." },
};

async function whoOptions(actor: Actor) {
  const [series, course] = await Promise.all([testBatchOptions(actor, "series"), testBatchOptions(actor, "course")]);
  return { series, course };
}

/** The next tests of the study plan that still have to be made. */
function ToMake({ role, rows }: { role: Role; rows: PlanRow[] }) {
  if (rows.length === 0) return null;
  return (
    <section aria-labelledby="to-make" className="mb-8 rounded-2xl border border-navy-100 bg-white p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 id="to-make" className="text-lg font-bold">Next in the study plan</h2>
        <Link href={`/${role}/study-plan`} className="inline-flex min-h-11 items-center text-sm font-semibold text-navy-800 underline-offset-4 hover:underline">See the whole plan</Link>
      </div>
      <ul className="divide-y divide-navy-100">
        {rows.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-3">
            <div className="min-w-0 flex-1 basis-72 [overflow-wrap:anywhere]">
              <p className="font-semibold text-navy-900">{p.title}</p>
              <p className="mt-0.5 text-sm text-slate-600">{[`${planDays(p)} ${p.toDay.slice(0, 4)}`, p.subject, p.batches.map((b) => b.label).join(", ")].filter(Boolean).join(" · ")}</p>
            </div>
            <div className="flex flex-wrap gap-x-4"><TestLinks p={p} role={role} /></div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Every test in one list, whoever it is for. */
export async function StaffTestsPage({ role, searchParams }: { role: Role; searchParams: SP }) {
  const base = testsPath(role);
  const actor = await staff(role, base);
  const sp = await searchParams;
  const [status, who] = [readStatus(sp.status), readWho(sp.who)];
  const [rows, toMake] = await Promise.all([listTestsForStaff(actor, status, who), testsToMake(actor, toDateInput(new Date(requestNow())))]);
  return (
    <>
      <PageHeader
        title="Tests"
        description="A test goes to everyone who has the test series and to students of the courses that include it. You can also make one for course students only."
        action={
          <div className="flex flex-wrap gap-2">
            <Link href={`${base}/upload`} className={buttonClasses({ variant: "outline" })}>Upload from Excel</Link>
            <Link href={`${base}/new`} className={buttonClasses()}>New test</Link>
          </div>
        }
      />
      {role === "teacher" && <p className="mb-5 text-sm text-slate-600">Looking for a series&rsquo; schedule? <Link href="/teacher/test-series" className="font-semibold text-navy-800 underline underline-offset-4">Test series schedules</Link></p>}
      <ToMake role={role} rows={toMake} />
      <WhoFilter base={base} status={status} current={who} />
      <StatusTabs base={base} current={status} who={who} />
      <TestsTable rows={rows} base={base} status={status} />
    </>
  );
}

/** The series themselves: what students buy, and its schedule. Their tests are made under Tests. */
export async function TestSeriesPage({ role }: { role: Role }) {
  const list = `/${role}/test-series`;
  const actor = await staff(role, list);
  const series = await listTestSeriesForStaff(actor);
  return (
    <>
      {role === "teacher" && <Breadcrumb role={role} current="Test series" />}
      <PageHeader
        title="Test series"
        description={role === "admin" ? "What students can buy: its details, price and schedule. Its tests are under Tests." : "Change the schedule students see. The tests are under Tests."}
        action={role === "admin" ? <Link href={`${list}/new`} className={buttonClasses()}>New test series</Link> : undefined}
      />
      {series.length === 0 ? (
        <EmptyState
          title="No test series yet"
          description={role === "admin" ? "Add a series first, for example one for PPMET. Then add its tests." : "Ask the admin to assign you to a test series."}
        />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">{series.map((s) => {
          const schedule = s.schedule.images.length ? "Change schedule" : "Upload schedule";
          const links = role === "admin" ? [{ label: "Edit series", href: `${list}/${s.id}` }, { label: schedule, href: `${list}/${s.id}#schedule` }] : [{ label: schedule, href: `${list}/${s.id}` }];
          return <SeriesCard key={s.id} s={s} links={links} />;
        })}</ul>
      )}
    </>
  );
}

type UploadAction = (prev: TestUploadState, fd: FormData) => Promise<TestUploadState>;

const canMake = (p: PlanRow) => p.kind === "test" && p.canEdit && !p.test;

/** Opened from a planned test that already has its test, or that isn't theirs to make. */
function PlanNotReady({ role, plan }: { role: Role; plan: PlanRow | null }) {
  const made = plan?.test;
  return (
    <>
      <Breadcrumb role={role} current="New" />
      <EmptyState
        title={made ? "This test has already been made" : "This planned test can't be used here"}
        description={made ? `“${made.title}” was made from this entry of the study plan.` : "It may have been changed or deleted, or it is for batches you don't teach."}
        action={<Link href={made ? `${testsPath(role)}/${made.id}` : `/${role}/study-plan`} className={buttonClasses()}>{made ? "Open the test" : "Go to the study plan"}</Link>}
      />
    </>
  );
}

function PlannedNote({ plan }: { plan: PlanRow }) {
  return (
    <div className="mb-6 max-w-3xl rounded-2xl border border-gold-300 bg-gold-50 p-4 text-sm text-navy-900">
      <p className="font-bold [overflow-wrap:anywhere]">From the study plan: {plan.title}, {planDays(plan)} {plan.toDay.slice(0, 4)}</p>
      <p className="mt-1">{[plan.subject, plan.unit].filter(Boolean).join(" · ")}</p>
      {plan.syllabus && <p className="mt-1 whitespace-pre-line">{plan.syllabus}</p>}
    </div>
  );
}

/** Makes a test from one Excel or CSV file. */
export async function UploadTestPage({ role, previewAction, commitAction, searchParams }: { role: Role; previewAction: UploadAction; commitAction: UploadAction; searchParams: SP }) {
  const path = `${testsPath(role)}/upload`;
  const { plan: planned } = await searchParams;
  const planId = typeof planned === "string" ? planned : "";
  const actor = await staff(role, planId ? `${path}?plan=${encodeURIComponent(planId)}` : path);
  const plan = planId ? await getPlanItem(actor, planId) : null;
  if (planId && (!plan || !canMake(plan))) return <PlanNotReady role={role} plan={plan} />;
  const who = await whoOptions(actor);
  return (
    <>
      <Breadcrumb role={role} current="Upload from Excel" />
      <PageHeader title="Upload a test" description="Make a whole test from one Excel file. You see it before anything is saved, and it starts as a draft. Its questions are added to the question bank too." />
      {plan && <PlannedNote plan={plan} />}
      {who.series.length + who.course.length === 0 ? <EmptyState {...EMPTY[role]} /> : <TestUploadFlow key={plan?.id} planId={plan?.id} template={`${path}/template`} previewAction={previewAction} commitAction={commitAction} />}
    </>
  );
}

/** Start from a full paper instead of a blank test. Links, so the form below opens with that paper's settings. Closed unless wanted: most tests are on a chapter. */
function PatternPicker({ path, chosen, plan, open }: { path: string; chosen?: PatternKey; plan?: string; open: boolean }) {
  const href = (pattern?: PatternKey) => { const q = new URLSearchParams({ ...(pattern && { pattern }), ...(plan && { plan }) }).toString(); return q ? `${path}?${q}` : path; };
  const card = (on: boolean) => cn("block h-full rounded-2xl border-2 p-4", on ? "border-navy-900 bg-navy-50" : "border-navy-100 bg-white hover:border-navy-300");
  return (
    <details open={open} className="mb-6 max-w-3xl rounded-2xl border border-navy-100 bg-white px-5">
      <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-navy-900">Making a full paper? <span className="font-normal text-slate-600">Start with its sections, marks and time filled in</span></summary>
      <nav aria-label="Start from"><ul className="grid gap-3 pb-5 pt-1 sm:grid-cols-2">
        <li><Link href={href()} aria-current={chosen ? undefined : "true"} className={card(!chosen)}><span className="block font-bold text-navy-900">Blank test</span><span className="mt-1 block text-sm text-slate-600">Set your own sections, marks and time.</span></Link></li>
        {PATTERN_KEYS.map((k) => (
          <li key={k}>
            <Link href={href(k)} aria-current={k === chosen ? "true" : undefined} className={card(k === chosen)}>
              <span className="block font-bold text-navy-900">{PATTERNS[k].label}</span>
              <span className="mt-1 block text-sm text-slate-600">{patternSummary(k)}</span>
              <span className="mt-1 block text-sm text-slate-600">{PATTERNS[k].sections.map((s) => `${s.name} ${s.questions}`).join(" · ")}</span>
            </Link>
          </li>
        ))}
      </ul></nav>
    </details>
  );
}

export async function NewTestPage({ role, action, searchParams }: { role: Role; action: (prev: AdminFormState, fd: FormData) => Promise<AdminFormState>; searchParams: SP }) {
  const { pattern: asked, plan: planned } = await searchParams;
  const pattern = isPattern(asked) ? asked : undefined;
  const path = `${testsPath(role)}/new`;
  const planId = typeof planned === "string" ? planned : "";
  const actor = await staff(role, planId ? `${path}?plan=${encodeURIComponent(planId)}` : path);
  const plan = planId ? await getPlanItem(actor, planId) : null;
  if (planId && (!plan || !canMake(plan))) return <PlanNotReady role={role} plan={plan} />;
  const who = await whoOptions(actor);
  return (
    <>
      <Breadcrumb role={role} current="New" />
      <PageHeader
        title="New test"
        description="Set the details first. On the next page you type its questions or choose them from the question bank."
        action={<Link href={`${testsPath(role)}/upload${plan ? `?plan=${plan.id}` : ""}`} className={buttonClasses({ variant: "outline" })}>Upload from Excel instead</Link>}
      />
      {role === "teacher" && who.series.length + who.course.length === 0 ? (
        <EmptyState {...EMPTY[role]} />
      ) : (
        <>
          {plan && <PlannedNote plan={plan} />}
          <PatternPicker path={path} chosen={pattern} plan={plan?.id} open={Boolean(pattern || (plan && plannedType(plan) === "mock"))} />
          <TestDetailsForm
            key={`${pattern ?? "blank"}${plan?.id ?? ""}`} action={action} options={who} pattern={pattern}
            plan={plan ? { id: plan.id, title: plan.title, type: plannedType(plan), area: plan.area, batches: plan.batches.map((b) => b.id), day: plan.fromDay, days: planDays(plan) } : undefined}
          />
        </>
      )}
    </>
  );
}

export async function TestPage({ role, actions, params }: { role: Role; actions: TestActions; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const base = testsPath(role);
  const actor = await staff(role, `${base}/${id}`);
  const t = await getTestForStaff(actor, id);
  if (!t) notFound();
  const editable = t.canManage && t.status === "draft";
  const [who, options] = await Promise.all([t.canManage ? whoOptions(actor) : { series: [], course: [] }, editable ? questionFormOptions(actor) : null]);
  // A teacher's form only offers their batches; keep any others already on the test so saving doesn't drop them silently.
  const known = new Set(who[t.area].map((b) => b.value));
  const extra = t.form.batches.map((value, i) => ({ value, label: t.batchLabels[i] })).filter((b) => !known.has(b.value));
  const problems = t.sections.flatMap((s) => s.questions).filter((q) => q.problem).length;
  return (
    <>
      <Breadcrumb role={role} current="Test" />
      <div className="mb-2 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-extrabold [overflow-wrap:anywhere] sm:text-3xl">{t.form.title}</h1>
        <AreaBadge area={t.area} />
        <TestStatusBadge status={t.status} />
      </div>
      <p className="mb-5 text-sm text-slate-600">{t.typeLabel}{!t.canManage && " · Made by another teacher: you can view, duplicate and see results."}</p>
      <TestLifecycle t={t} base={base} action={actions.testOp} />
      {editable && problems > 0 && (
        <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm font-medium text-red-800">
          {problems === 1 ? "1 question was" : `${problems} questions were`} archived or deleted in the bank. Swap or remove {problems === 1 ? "it" : "them"} before publishing.
        </p>
      )}
      <div className="mt-6"><TestFacts t={t} /></div>

      <div className="mt-10 grid gap-10 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-labelledby="questions">
          <h2 id="questions" className="mb-1 text-xl font-bold">Questions</h2>
          <p className="mb-4 text-sm text-slate-600">
            {editable
              ? "Changes save straight away. Publishing copies each question as it is then, so later edits in the bank don't change this test."
              : t.status === "draft"
                ? "Only the teacher who made this test, or an admin, can change it."
                : "Students see these exact questions. To change them, move the test back to draft (only possible before anyone takes it) or duplicate it."}
          </p>
          <TestSections t={t} base={base} actions={actions} options={options} editable={editable} />
        </section>
        {t.canManage && (
          <section aria-labelledby="details">
            <h2 id="details" className="mb-4 text-xl font-bold">Details</h2>
            <TestDetailsForm action={actions.saveTest} id={t.id} area={t.area} initial={t.form} options={{ ...who, [t.area]: [...who[t.area], ...extra] }} locked={t.attempts > 0} />
          </section>
        )}
      </div>
    </>
  );
}

export async function AddQuestionsPage({ role, action, params, searchParams }: {
  role: Role; action: (prev: AdminFormState, fd: FormData) => Promise<AdminFormState>; params: Promise<{ id: string }>; searchParams: SP;
}) {
  const { id } = await params;
  const base = testsPath(role);
  const actor = await staff(role, `${base}/${id}/add`);
  const t = await getTestForStaff(actor, id);
  if (!t) notFound();
  const sp = await searchParams;
  const section = t.sections.find((s) => s.key === sp.section)?.key ?? t.sections[0].key;
  const here = `${base}/${id}/add`;
  if (!t.canManage || t.status !== "draft") {
    return (
      <>
        <Breadcrumb role={role} current="Add questions" test={{ id, title: t.form.title }} />
        <EmptyState title="This test can't be changed" description="Questions can be added only to a draft you made." />
      </>
    );
  }
  const filters = { ...readQuestionFilters(sp), archived: false };
  const [{ rows, total, pageSize }, options] = await Promise.all([listQuestions(actor, filters), questionFormOptions(actor)]);
  return (
    <>
      <Breadcrumb role={role} current="Add questions" test={{ id, title: t.form.title }} />
      <PageHeader
        title="Add questions"
        description={`${t.totals.questions} in the test so far. Filter the bank, tick questions and add them to a section.`}
        action={<Link href={`${base}/${id}`} className={buttonClasses({ variant: "outline" })}>Back to test</Link>}
      />
      <QuestionFiltersForm base={here} filters={filters} options={options} hidden={{ section }} archivedFilter={false} />
      {rows.length === 0 ? (
        <EmptyState title="No questions match" description="Try fewer filters, or add questions to the bank first." />
      ) : (
        <>
          <p className="mb-2 text-sm text-slate-600">{total === 1 ? "1 question" : `${total.toLocaleString("en-IN")} questions`}</p>
          <BankPicker action={action} testId={id} sections={t.sections} section={section} rows={rows} inTest={t.sections.flatMap((s) => s.questions.map((q) => q.questionId))} />
        </>
      )}
      <Pager page={filters.page ?? 1} pages={Math.max(1, Math.ceil(total / pageSize))} href={(p) => `${here}${questionQuery(filters, { section, ...(p > 1 ? { page: String(p) } : {}) })}`} />
    </>
  );
}

/** Type questions straight into a section. They are kept in the question bank too. */
export async function WriteQuestionsPage({ role, action, params, searchParams }: {
  role: Role; action: (prev: AdminFormState, fd: FormData) => Promise<AdminFormState>; params: Promise<{ id: string }>; searchParams: SP;
}) {
  const { id } = await params;
  const base = testsPath(role);
  const actor = await staff(role, `${base}/${id}/write`);
  const t = await getTestForStaff(actor, id);
  if (!t) notFound();
  const crumb = <Breadcrumb role={role} current="Type questions" test={{ id, title: t.form.title }} />;
  if (!t.canManage || t.status !== "draft") {
    return <>{crumb}<EmptyState title="This test can't be changed" description="Questions can be added only to a draft you made." /></>;
  }
  const sp = await searchParams;
  const section = t.sections.find((s) => s.key === sp.section) ?? t.sections[0];
  const options = await questionFormOptions(actor);
  // A section named after its subject, as in a full paper, or the only subject this teacher has.
  const subject = options.subjects.find((s) => s.label.toLowerCase() === section.name.trim().toLowerCase()) ?? (options.subjects.length === 1 ? options.subjects[0] : undefined);
  const has = section.targetQuestions ? `${section.questions.length} of ${section.targetQuestions} questions so far` : `${section.questions.length} so far`;
  return (
    <>
      {crumb}
      <PageHeader
        title="Type questions"
        description={`For ${section.name}: ${has}. +${section.marksPerQuestion} for right${section.negativeMarks ? `, −${section.negativeMarks} for wrong` : ""}.${t.form.skipOption ? " Fill in options A to D only: the test adds option E itself." : ""} They are saved to the question bank too.`}
        action={<Link href={`${base}/${id}`} className={buttonClasses({ variant: "outline" })}>Back to test</Link>}
      />
      {options.subjects.length === 0 ? (
        <EmptyState title="No subjects yet" description={role === "admin" ? "Add a subject first." : "Ask the admin to assign you a subject."} />
      ) : (
        <NewQuestionsForm
          key={section.key} action={action} options={options} seedIds={seedOptionIds()}
          section={{ testId: id, key: section.key, subjectId: subject?.value, marks: { right: section.marksPerQuestion, wrong: section.negativeMarks } }}
        />
      )}
    </>
  );
}

export async function TestResultsPage({ role, params }: { role: Role; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const base = testsPath(role);
  const actor = await staff(role, `${base}/${id}/results`);
  const r = await testResultsForStaff(actor, id);
  if (!r) notFound();
  return (
    <>
      <Breadcrumb role={role} current="Results" test={{ id, title: r.test.title }} />
      <PageHeader
        title="Results"
        description={`${r.test.title} · ${r.test.questions} questions · ${r.test.maxScore} marks`}
        action={r.rows.length > 0 ? <a href={`${base}/${id}/results/export`} className={buttonClasses({ variant: "outline" })} download>Download CSV</a> : undefined}
      />
      <ResultsView r={r} />
    </>
  );
}
