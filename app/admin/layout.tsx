import { AdminNav } from "@/components/admin/admin-nav";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: "Admin dashboard", path: "/admin", noIndex: true });

// Everything here depends on the signed-in user, so navigations wait for the session.
export const instant = false;

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return <DashboardShell area="Admin" nav={<AdminNav />}>{children}</DashboardShell>;
}
