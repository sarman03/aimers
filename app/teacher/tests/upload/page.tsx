import { UploadTestPage } from "@/components/exams/staff-pages";
import { commitTestUploadAction, previewTestUploadAction } from "../actions";

export const instant = false;

export default function Page({ searchParams }: PageProps<"/teacher/tests/upload">) {
  return <UploadTestPage role="teacher" previewAction={previewTestUploadAction} commitAction={commitTestUploadAction} searchParams={searchParams} />;
}
