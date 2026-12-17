import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { TEACHER_NAV } from "@/components/dashboard/teacher-nav";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: "Teacher dashboard", path: "/teacher", noIndex: true });

// Everything here depends on the signed-in user, so navigations wait for the session.
// Revisit with `"use cache: private"` once dashboards show real data.
export const instant = false;

export default function TeacherLayout({ children }: LayoutProps<"/teacher">) {
  return <DashboardShell area="Teacher" items={TEACHER_NAV}>{children}</DashboardShell>;
}
