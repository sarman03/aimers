import { NewTestPage } from "@/components/exams/staff-pages";
import { saveTestAction } from "../actions";

export const instant = false;

export default function Page({ searchParams }: PageProps<"/admin/tests/new">) {
  return <NewTestPage role="admin" area="course" action={saveTestAction} searchParams={searchParams} />;
}
