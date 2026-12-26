import { NewTestPage } from "@/components/exams/staff-pages";
import { saveTestAction } from "../actions";

export const instant = false;

export default function Page({ searchParams }: PageProps<"/teacher/tests/new">) {
  return <NewTestPage role="teacher" action={saveTestAction} searchParams={searchParams} />;
}
