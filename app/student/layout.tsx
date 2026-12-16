import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { StudentNav } from "@/components/dashboard/student-nav";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: "Student dashboard", path: "/student", noIndex: true });

// Everything here depends on the signed-in user, so navigations wait for the session.
// Revisit with `"use cache: private"` once dashboards show real data.
export const instant = false;

export default function StudentLayout({ children }: LayoutProps<"/student">) {
  return <DashboardShell area="Student" nav={<StudentNav />}>{children}</DashboardShell>;
}
