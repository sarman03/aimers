import { LecturesListPage } from "@/components/lectures/staff-pages";

export const instant = false;

export default function Page({ searchParams }: PageProps<"/admin/lectures">) {
  return <LecturesListPage role="admin" base="/admin/lectures" searchParams={searchParams} />;
}
