import Link from "next/link";
import { PageHeader } from "@/components/admin/page-header";
import { ImportFlow } from "@/components/questions/import-flow";
import { requireRole } from "@/lib/auth/session";
import { commitImportAction, previewImportAction } from "../actions";

export const instant = false;

export default async function ImportQuestionsPage() {
  await requireRole(["admin"], "/admin/questions/import");
  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-3 text-sm text-slate-600">
        <Link href="/admin/questions" className="font-semibold text-navy-800 underline-offset-4 hover:underline">Question bank</Link> / Upload from Excel
      </nav>
      <PageHeader
        title="Upload questions"
        description="Add many questions to the question bank from one Excel file. You see them before anything is saved."
      />
      <ImportFlow base="/admin/questions" previewAction={previewImportAction} commitAction={commitImportAction} />
    </>
  );
}
