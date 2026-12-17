import { LecturesListPage } from "@/components/lectures/staff-pages";

export const instant = false;

export default function Page({ searchParams }: PageProps<"/teacher/lectures">) {
  return <LecturesListPage role="teacher" base="/teacher/lectures" searchParams={searchParams} />;
}
