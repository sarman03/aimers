import { Flash } from "@/components/admin/flash";
import { PageHeader } from "@/components/admin/page-header";
import { Pager } from "@/components/materials/staff-materials";
import { QuestionActions, QuestionFiltersForm, QuestionsTable } from "@/components/questions/questions-list";
import { requireRole } from "@/lib/auth/session";
import { questionQuery, readQuestionFilters } from "@/lib/questions/filters";
import { listQuestions, questionFormOptions } from "@/lib/questions/questions";

export const instant = false;

const BASE = "/admin/questions";

export default async function QuestionsPage({ searchParams }: PageProps<"/admin/questions">) {
  const user = await requireRole(["admin"], BASE);
  const actor = { id: user.id, role: user.role };
  const filters = readQuestionFilters(await searchParams);
  const [{ rows, total, pageSize }, options] = await Promise.all([listQuestions(actor, filters), questionFormOptions(actor)]);
  const filtered = Boolean(filters.q || filters.exam || filters.subject || filters.chapter || filters.topic || filters.difficulty || filters.author || filters.from || filters.archived);
  return (
    <>
      <Flash searchParams={searchParams} />
      <PageHeader title="Question bank" description="Multiple-choice questions for tests, by subject, chapter, topic and difficulty. Edits are versioned; tests keep the version they were built with." action={<QuestionActions base={BASE} filters={filters} />} />
      <QuestionFiltersForm base={BASE} filters={filters} options={options} />
      <QuestionsTable rows={rows} base={BASE} total={total} filtered={filtered} />
      <Pager page={filters.page ?? 1} pages={Math.max(1, Math.ceil(total / pageSize))} href={(p) => `${BASE}${questionQuery(filters, p > 1 ? { page: String(p) } : {})}`} />
    </>
  );
}
