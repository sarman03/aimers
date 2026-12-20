import Link from "next/link";
import { PageHeader } from "@/components/admin/page-header";
import { NewQuestionsForm } from "@/components/questions/question-form";
import { requireRole } from "@/lib/auth/session";
import { seedOptionIds } from "@/lib/questions/new-ids";
import { questionFormOptions } from "@/lib/questions/questions";
import { saveNewQuestionsAction } from "../actions";

export const instant = false;

export default async function NewQuestionPage() {
  const user = await requireRole(["teacher"], "/teacher/questions/new");
  const options = await questionFormOptions({ id: user.id, role: user.role });
  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-3 text-sm text-slate-600">
        <Link href="/teacher/questions" className="font-semibold text-navy-800 underline-offset-4 hover:underline">Question bank</Link> / Add questions
      </nav>
      <PageHeader title="Add questions" description="Add one question, or several of the same subject at once with “Add another question”. They are all saved together." />
      <NewQuestionsForm action={saveNewQuestionsAction} options={options} seedIds={seedOptionIds()} />
    </>
  );
}
