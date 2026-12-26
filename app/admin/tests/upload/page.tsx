import { UploadTestPage } from "@/components/exams/staff-pages";
import { commitTestUploadAction, previewTestUploadAction } from "../actions";

export const instant = false;

export default function Page({ searchParams }: PageProps<"/admin/tests/upload">) {
  return <UploadTestPage role="admin" previewAction={previewTestUploadAction} commitAction={commitTestUploadAction} searchParams={searchParams} />;
}
