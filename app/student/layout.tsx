import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: "Student dashboard", path: "/student", noIndex: true });

export default function StudentLayout({ children }: LayoutProps<"/student">) {
  return <DashboardShell area="Student">{children}</DashboardShell>;
}
