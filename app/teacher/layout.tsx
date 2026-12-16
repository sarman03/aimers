import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: "Teacher dashboard", path: "/teacher", noIndex: true });

export default function TeacherLayout({ children }: LayoutProps<"/teacher">) {
  return <DashboardShell area="Teacher">{children}</DashboardShell>;
}
