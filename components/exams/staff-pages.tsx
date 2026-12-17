import Link from "next/link";
import { notFound } from "next/navigation";
import { Flash } from "@/components/admin/flash";
import { PageHeader } from "@/components/admin/page-header";
import { Pager } from "@/components/materials/staff-materials";
import { QuestionFiltersForm } from "@/components/questions/questions-list";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import type { Actor } from "@/lib/admin/actor";
import type { AdminFormState } from "@/lib/admin/form-data";
import { requireRole } from "@/lib/auth/session";
import { getTestForStaff, listTestsForStaff, testBatchOptions } from "@/lib/exams/builder";
import { testResultsForStaff } from "@/lib/exams/views";
import { questionQuery, readQuestionFilters } from "@/lib/questions/filters";
import { listQuestions, questionFormOptions } from "@/lib/questions/questions";
import { BankPicker } from "./bank-picker";
import { TestDetailsForm } from "./test-details-form";
import {
  Breadcrumb, ResultsView, StatusTabs, TestFacts, TestLifecycle, TestSections, TestStatusBadge, TestsTable, readStatus, type TestActions,
} from "./staff-tests";

type Role = "admin" | "teacher";
type SP = Promise<Record<string, string | string[] | undefined>>;

async function staff(role: Role, path: string): Promise<Actor> {
  const user = await requireRole([role], path);
  return { id: user.id, role: user.role };
}

export async function TestsListPage({ role, base, searchParams }: { role: Role; base: string; searchParams: SP }) {
  const actor = await staff(role, base);
  const status = readStatus((await searchParams).status);
  const rows = await listTestsForStaff(actor, status);
  return (
    <>
      <Flash searchParams={searchParams} />
      <PageHeader
        title="Tests"
        description={role === "admin" ? "Build tests from the question bank and publish them to batches." : "Tests for your batches. You can change the tests you made."}
        action={<Link href={`${base}/new`} className={buttonClasses()}>New test</Link>}
      />
      <StatusTabs base={base} current={status} />
      <TestsTable rows={rows} base={base} status={status} />
    </>
  );
}

export async function NewTestPage({ role, base, action }: { role: Role; base: string; action: (prev: AdminFormState, fd: FormData) => Promise<AdminFormState> }) {
  const actor = await staff(role, `${base}/new`);
  const batchOptions = await testBatchOptions(actor);
  return (
    <>
      <Breadcrumb base={base} current="New" />
      <PageHeader title="New test" description="Set the details first. You add sections and questions on the next page." />
      {role === "teacher" && batchOptions.length === 0 ? (
        <EmptyState title="No batches yet" description="Tests are given to your batches. Ask the admin to assign you a batch." />
      ) : (
        <TestDetailsForm action={action} batchOptions={batchOptions} />
      )}
    </>
  );
}

export async function TestPage({ role, base, actions, params, searchParams }: { role: Role; base: string; actions: TestActions; params: Promise<{ id: string }>; searchParams: SP }) {
  const { id } = await params;
  const actor = await staff(role, `${base}/${id}`);
  const t = await getTestForStaff(actor, id);
  if (!t) notFound();
  const editable = t.canManage && t.status === "draft";
  const [batchOptions, options] = await Promise.all([t.canManage ? testBatchOptions(actor) : [], editable ? questionFormOptions(actor) : null]);
  // A teacher's form only offers their batches; keep any others already on the test so saving doesn't drop them silently.
  const known = new Set(batchOptions.map((b) => b.value));
  const extra = t.form.batches.map((value, i) => ({ value, label: t.batchLabels[i] })).filter((b) => !known.has(b.value));
  const problems = t.sections.flatMap((s) => s.questions).filter((q) => q.problem).length;
  return (
    <>
      <Flash searchParams={searchParams} />
      <Breadcrumb base={base} current="Test" />
      <div className="mb-2 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-extrabold [overflow-wrap:anywhere] sm:text-3xl">{t.form.title}</h1>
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
            <TestDetailsForm action={actions.saveTest} id={t.id} initial={t.form} batchOptions={[...batchOptions, ...extra]} locked={t.attempts > 0} />
          </section>
        )}
      </div>
    </>
  );
}

export async function AddQuestionsPage({ role, base, action, params, searchParams }: {
  role: Role; base: string; action: (prev: AdminFormState, fd: FormData) => Promise<AdminFormState>; params: Promise<{ id: string }>; searchParams: SP;
}) {
  const { id } = await params;
  const actor = await staff(role, `${base}/${id}/add`);
  const t = await getTestForStaff(actor, id);
  if (!t) notFound();
  const sp = await searchParams;
  const section = t.sections.find((s) => s.key === sp.section)?.key ?? t.sections[0].key;
  const here = `${base}/${id}/add`;
  if (!t.canManage || t.status !== "draft") {
    return (
      <>
        <Breadcrumb base={base} current="Add questions" test={{ id, title: t.form.title }} />
        <EmptyState title="This test can't be changed" description="Questions can be added only to a draft you made." />
      </>
    );
  }
  const filters = { ...readQuestionFilters(sp), archived: false };
  const [{ rows, total, pageSize }, options] = await Promise.all([listQuestions(actor, filters), questionFormOptions(actor)]);
  return (
    <>
      <Breadcrumb base={base} current="Add questions" test={{ id, title: t.form.title }} />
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

export async function TestResultsPage({ role, base, params }: { role: Role; base: string; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await staff(role, `${base}/${id}/results`);
  const r = await testResultsForStaff(actor, id);
  if (!r) notFound();
  return (
    <>
      <Breadcrumb base={base} current="Results" test={{ id, title: r.test.title }} />
      <PageHeader
        title="Results"
        description={`${r.test.title} · ${r.test.questions} questions · ${r.test.maxScore} marks`}
        action={r.rows.length > 0 ? <a href={`${base}/${id}/results/export`} className={buttonClasses({ variant: "outline" })} download>Download CSV</a> : undefined}
      />
      <ResultsView r={r} />
    </>
  );
}
