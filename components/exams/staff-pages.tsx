import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/admin/page-header";
import { Pager } from "@/components/materials/staff-materials";
import { QuestionFiltersForm } from "@/components/questions/questions-list";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import type { Actor } from "@/lib/admin/actor";
import type { AdminFormState } from "@/lib/admin/form-data";
import { listTestSeriesForStaff } from "@/lib/admin/catalog/test-series";
import { requireRole } from "@/lib/auth/session";
import { AREA_TEXT, testPaths, type TestArea } from "@/lib/exams/area";
import { getTestForStaff, listTestsForStaff, testBatchOptions } from "@/lib/exams/builder";
import { PATTERN_KEYS, PATTERNS, isPattern, patternSummary, type PatternKey } from "@/lib/exams/patterns";
import type { TestUploadState } from "@/lib/exams/upload-form";
import { testResultsForStaff } from "@/lib/exams/views";
import { planDays } from "@/lib/plan/labels";
import { getPlanItem, plannedType, type PlanRow } from "@/lib/plan/plan";
import { questionQuery, readQuestionFilters } from "@/lib/questions/filters";
import { listQuestions, questionFormOptions } from "@/lib/questions/questions";
import { cn } from "@/lib/utils";
import { BankPicker } from "./bank-picker";
import { SeriesCard } from "./series-card";
import { TestDetailsForm } from "./test-details-form";
import { TestUploadFlow } from "./test-upload-flow";
import {
  AreaBadge, Breadcrumb, ResultsView, StatusTabs, TestFacts, TestLifecycle, TestSections, TestStatusBadge, TestsTable, readStatus, type TestActions,
} from "./staff-tests";

type Role = "admin" | "teacher";
type SP = Promise<Record<string, string | string[] | undefined>>;

async function staff(role: Role, path: string): Promise<Actor> {
  const user = await requireRole([role], path);
  return { id: user.id, role: user.role };
}

/** Old links and links shared by both kinds of test point at one address; send them to the test's own place. */
function keepInPlace(role: Role, area: TestArea, actual: TestArea, id: string, rest = "") {
  if (actual !== area) redirect(`${testPaths(role, actual).tests}/${id}${rest}`);
}

const newTestLink = (role: Role, area: TestArea) => <Link href={`${testPaths(role, area).tests}/new`} className={buttonClasses()}>{AREA_TEXT[area].newTitle}</Link>;

/** The tests of one area with their status tabs. Shown under the series cards, or alone on the Chapter tests page. */
export async function TestsList({ actor, role, area, searchParams }: { actor: Actor; role: Role; area: TestArea; searchParams: SP }) {
  const { list, tests } = testPaths(role, area);
  const status = readStatus((await searchParams).status);
  return (
    <>
      <StatusTabs base={list} current={status} />
      <TestsTable rows={await listTestsForStaff(actor, status, area)} base={tests} status={status} area={area} />
    </>
  );
}

export async function ChapterTestsPage({ role, searchParams }: { role: Role; searchParams: SP }) {
  const { list } = testPaths(role, "course");
  const actor = await staff(role, list);
  return (
    <>
      <PageHeader
        title="Chapter tests"
        description="Chapter, topic and practice tests for your course batches. Only students of the batches you choose get them."
        action={newTestLink(role, "course")}
      />
      <p className="mb-5 text-sm text-slate-600">Students who bought only a test series don&rsquo;t get these. Put scheduled tests in Test series. <Link href={testPaths(role, "series").list} className="font-semibold text-navy-800 underline underline-offset-4">Go to Test series</Link></p>
      <TestsList actor={actor} role={role} area="course" searchParams={searchParams} />
    </>
  );
}

export async function TestSeriesPage({ role, searchParams }: { role: Role; searchParams: SP }) {
  const { list, tests } = testPaths(role, "series");
  const actor = await staff(role, list);
  const series = await listTestSeriesForStaff(actor);
  return (
    <>
      <PageHeader
        title="Test series"
        description="Tests here go to everyone who has the series, and to students of the courses that include it."
        action={role === "admin" ? <Link href={`${list}/new`} className={buttonClasses({ variant: series.length ? "outline" : "primary" })}>New test series</Link> : undefined}
      />
      {series.length === 0 ? (
        <EmptyState
          title="No test series yet"
          description={role === "admin" ? "Add a series first, for example one for PPMET. Then add its tests." : "Ask the admin to assign you to a test series."}
        />
      ) : (
        <>
          <ul className="grid gap-4 md:grid-cols-2">{series.map((s) => {
            const schedule = s.schedule.images.length ? "Change schedule" : "Upload schedule";
            const links = role === "admin" ? [{ label: "Edit series", href: `${list}/${s.id}` }, { label: schedule, href: `${list}/${s.id}#schedule` }] : [{ label: schedule, href: `${list}/${s.id}` }];
            return <SeriesCard key={s.id} s={s} links={links} />;
          })}</ul>
          <div className="mb-4 mt-10 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold">Tests in these series</h2>
            <div className="flex flex-wrap gap-2">
              <Link href={`${tests}/upload`} className={buttonClasses({ variant: "outline" })}>Upload from Excel</Link>
              <Link href={`${tests}/new`} className={buttonClasses()}>{AREA_TEXT.series.newTitle}</Link>
            </div>
          </div>
        </>
      )}
      {(series.length > 0 || role === "teacher") && <TestsList actor={actor} role={role} area="series" searchParams={searchParams} />}
    </>
  );
}

const NO_SERIES = {
  admin: { title: "No test series yet", description: "Add a test series first, then make its tests." },
  teacher: { title: "No test series yet", description: "Ask the admin to assign you to a test series." },
};

type UploadAction = (prev: TestUploadState, fd: FormData) => Promise<TestUploadState>;

const canMake = (p: PlanRow, area: TestArea) => p.kind === "test" && p.canEdit && !p.test && p.area === area;

/** Opened from a planned test that already has its test, or that isn't theirs to make. */
function PlanNotReady({ role, area, plan }: { role: Role; area: TestArea; plan: PlanRow | null }) {
  const made = plan?.test;
  return (
    <>
      <Breadcrumb role={role} area={area} current="New" />
      <EmptyState
        title={made ? "This test has already been made" : "This planned test can't be used here"}
        description={made ? `“${made.title}” was made from this entry of the study plan.` : "It may have been changed or deleted, or it is for batches you don't teach."}
        action={<Link href={made ? `${testPaths(role, made.area).tests}/${made.id}` : `/${role}/study-plan`} className={buttonClasses()}>{made ? "Open the test" : "Go to the study plan"}</Link>}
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

/** Makes a series test from one Excel or CSV file. */
export async function UploadTestPage({ role, previewAction, commitAction, searchParams }: { role: Role; previewAction: UploadAction; commitAction: UploadAction; searchParams: SP }) {
  const path = `${testPaths(role, "series").tests}/upload`;
  const { plan: planned } = await searchParams;
  const planId = typeof planned === "string" ? planned : "";
  const actor = await staff(role, planId ? `${path}?plan=${encodeURIComponent(planId)}` : path);
  const plan = planId ? await getPlanItem(actor, planId) : null;
  if (planId && (!plan || !canMake(plan, "series"))) return <PlanNotReady role={role} area="series" plan={plan} />;
  const series = await testBatchOptions(actor, "series");
  return (
    <>
      <Breadcrumb role={role} area="series" current="Upload from Excel" />
      <PageHeader title="Upload a series test" description="Make a whole test from one Excel file. You see it before anything is saved, and it starts as a draft. Its questions are added to the question bank too." />
      {plan && <PlannedNote plan={plan} />}
      {series.length === 0 ? <EmptyState {...NO_SERIES[role]} /> : <TestUploadFlow key={plan?.id} planId={plan?.id} template={`${path}/template`} previewAction={previewAction} commitAction={commitAction} />}
    </>
  );
}

/** Start from a full paper or from nothing. Links, so the form below opens with that paper's settings. */
function PatternPicker({ path, chosen, plan }: { path: string; chosen?: PatternKey; plan?: string }) {
  const href = (pattern?: PatternKey) => { const q = new URLSearchParams({ ...(pattern && { pattern }), ...(plan && { plan }) }).toString(); return q ? `${path}?${q}` : path; };
  const card = (on: boolean) => cn("block h-full rounded-2xl border-2 p-4", on ? "border-navy-900 bg-navy-50" : "border-navy-100 bg-white hover:border-navy-300");
  return (
    <nav aria-label="Start from" className="mb-6 max-w-3xl">
      <ul className="grid gap-3 sm:grid-cols-2">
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
      </ul>
    </nav>
  );
}

export async function NewTestPage({ role, area, action, searchParams }: { role: Role; area: TestArea; action: (prev: AdminFormState, fd: FormData) => Promise<AdminFormState>; searchParams: SP }) {
  const { pattern: asked, plan: planned } = await searchParams;
  // Series tests can start from a full paper.
  const pattern = area === "series" && isPattern(asked) ? asked : undefined;
  const path = `${testPaths(role, area).tests}/new`;
  const planId = typeof planned === "string" ? planned : "";
  const actor = await staff(role, planId ? `${path}?plan=${encodeURIComponent(planId)}` : path);
  const plan = planId ? await getPlanItem(actor, planId) : null;
  if (planId && (!plan || !canMake(plan, area))) return <PlanNotReady role={role} area={area} plan={plan} />;
  const batchOptions = await testBatchOptions(actor, area);
  const nothing = area === "series"
    ? NO_SERIES[role]
    : { title: "No batches yet", description: "Tests are given to your batches. Ask the admin to assign you a batch." };
  return (
    <>
      <Breadcrumb role={role} area={area} current="New" />
      <PageHeader title={AREA_TEXT[area].newTitle} description="Set the details first. You add sections and questions on the next page." />
      {(role === "teacher" || area === "series") && batchOptions.length === 0 ? (
        <EmptyState {...nothing} />
      ) : (
        <>
          {plan && <PlannedNote plan={plan} />}
          {area === "series" && <PatternPicker path={path} chosen={pattern} plan={plan?.id} />}
          <TestDetailsForm
            key={`${pattern ?? "blank"}${plan?.id ?? ""}`} action={action} area={area} batchOptions={batchOptions} pattern={pattern}
            plan={plan ? { id: plan.id, title: plan.title, type: plannedType(plan), batches: plan.batches.map((b) => b.id), day: plan.fromDay, days: planDays(plan) } : undefined}
          />
        </>
      )}
    </>
  );
}

export async function TestPage({ role, area, actions, params }: { role: Role; area: TestArea; actions: TestActions; params: Promise<{ id: string }>; searchParams: SP }) {
  const { id } = await params;
  const base = testPaths(role, area).tests;
  const actor = await staff(role, `${base}/${id}`);
  const t = await getTestForStaff(actor, id);
  if (!t) notFound();
  keepInPlace(role, area, t.area, id);
  const editable = t.canManage && t.status === "draft";
  const [batchOptions, options] = await Promise.all([t.canManage ? testBatchOptions(actor, area) : [], editable ? questionFormOptions(actor) : null]);
  // A teacher's form only offers their batches; keep any others already on the test so saving doesn't drop them silently.
  const known = new Set(batchOptions.map((b) => b.value));
  const extra = t.form.batches.map((value, i) => ({ value, label: t.batchLabels[i] })).filter((b) => !known.has(b.value));
  const problems = t.sections.flatMap((s) => s.questions).filter((q) => q.problem).length;
  return (
    <>
      <Breadcrumb role={role} area={area} current="Test" />
      <div className="mb-2 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-extrabold [overflow-wrap:anywhere] sm:text-3xl">{t.form.title}</h1>
        <AreaBadge area={area} />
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
            <TestDetailsForm action={actions.saveTest} area={area} id={t.id} initial={t.form} batchOptions={[...batchOptions, ...extra]} locked={t.attempts > 0} />
          </section>
        )}
      </div>
    </>
  );
}

export async function AddQuestionsPage({ role, area, action, params, searchParams }: {
  role: Role; area: TestArea; action: (prev: AdminFormState, fd: FormData) => Promise<AdminFormState>; params: Promise<{ id: string }>; searchParams: SP;
}) {
  const { id } = await params;
  const base = testPaths(role, area).tests;
  const actor = await staff(role, `${base}/${id}/add`);
  const t = await getTestForStaff(actor, id);
  if (!t) notFound();
  keepInPlace(role, area, t.area, id, "/add");
  const sp = await searchParams;
  const section = t.sections.find((s) => s.key === sp.section)?.key ?? t.sections[0].key;
  const here = `${base}/${id}/add`;
  if (!t.canManage || t.status !== "draft") {
    return (
      <>
        <Breadcrumb role={role} area={area} current="Add questions" test={{ id, title: t.form.title }} />
        <EmptyState title="This test can't be changed" description="Questions can be added only to a draft you made." />
      </>
    );
  }
  const filters = { ...readQuestionFilters(sp), archived: false };
  const [{ rows, total, pageSize }, options] = await Promise.all([listQuestions(actor, filters), questionFormOptions(actor)]);
  return (
    <>
      <Breadcrumb role={role} area={area} current="Add questions" test={{ id, title: t.form.title }} />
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

export async function TestResultsPage({ role, area, params }: { role: Role; area: TestArea; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const base = testPaths(role, area).tests;
  const actor = await staff(role, `${base}/${id}/results`);
  const r = await testResultsForStaff(actor, id);
  if (!r) notFound();
  keepInPlace(role, area, r.test.area, id, "/results");
  return (
    <>
      <Breadcrumb role={role} area={area} current="Results" test={{ id, title: r.test.title }} />
      <PageHeader
        title="Results"
        description={`${r.test.title} · ${r.test.questions} questions · ${r.test.maxScore} marks`}
        action={r.rows.length > 0 ? <a href={`${base}/${id}/results/export`} className={buttonClasses({ variant: "outline" })} download>Download CSV</a> : undefined}
      />
      <ResultsView r={r} />
    </>
  );
}
