import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({ title: "Admin dashboard", path: "/admin", noIndex: true });

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return <DashboardShell area="Admin">{children}</DashboardShell>;
}
