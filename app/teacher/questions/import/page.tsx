import Link from "next/link";
import { PageHeader } from "@/components/admin/page-header";
import { ImportFlow } from "@/components/questions/import-flow";
import { requireRole } from "@/lib/auth/session";
import { commitImportAction, previewImportAction } from "../actions";

export const instant = false;

export default async function ImportQuestionsPage() {
  await requireRole(["teacher"], "/teacher/questions/import");
  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-3 text-sm text-slate-600">
        <Link href="/teacher/questions" className="font-semibold text-navy-800 underline-offset-4 hover:underline">Question bank</Link> / Import
      </nav>
      <PageHeader
        title="Import questions"
        description="One question per row. Columns: exam, subject, chapter, topic, difficulty, question, option_a to option_f, correct (a letter), explanation, marks, negative_marks, image_url. You'll see a preview before anything is saved."
      />
      <ImportFlow base="/teacher/questions" previewAction={previewImportAction} commitAction={commitImportAction} />
    </>
  );
}
